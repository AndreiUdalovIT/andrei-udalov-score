import 'server-only';

import { randomUUID } from 'node:crypto';

import {
  accountDeletionSchema,
  passwordChangeSchema,
  profileAccountHeader,
  registrationSchema,
  usernameUpdateSchema,
} from '@/lib/auth/credentials';

import { isAllowedAuthOrigin, type createAuth } from './config';

const postPaths = new Set([
  '/api/auth/get-session',
  '/api/auth/sign-in/username',
  '/api/auth/is-username-available',
  '/api/auth/sign-out',
]);

function jsonError(code: string, status: number) {
  return Response.json(
    { code },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function isJsonRequest(request: Request) {
  const type = request.headers.get('content-type')?.split(';')[0]?.trim();
  return type?.toLowerCase() === 'application/json';
}

function forwardAuthJson(
  request: Request,
  auth: ReturnType<typeof createAuth>,
  pathname: string,
  body: object,
) {
  const url = new URL(request.url);
  url.pathname = pathname;
  url.search = '';

  // Use the library's own HTTP handler so CSRF, rate limits and cookies apply.
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  return auth.handler(
    new Request(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
  );
}

async function register(request: Request, auth: ReturnType<typeof createAuth>) {
  if (!isJsonRequest(request)) return jsonError('UNSUPPORTED_MEDIA_TYPE', 415);

  const input = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return jsonError('INVALID_REGISTRATION', 400);

  const { username, password } = input.data;
  return forwardAuthJson(request, auth, '/api/auth/sign-up/email', {
    username,
    password,
    name: username,
    email: `${randomUUID()}@accounts.invalid`,
  });
}

async function updateUsername(
  request: Request,
  auth: ReturnType<typeof createAuth>,
) {
  if (!isJsonRequest(request)) return jsonError('UNSUPPORTED_MEDIA_TYPE', 415);

  const input = usernameUpdateSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return jsonError('INVALID_USERNAME', 400);

  const sessionError = await checkProfileAccount(request, auth);
  if (sessionError) return sessionError;

  const { username } = input.data;
  return forwardAuthJson(request, auth, '/api/auth/update-user', {
    username,
    name: username,
    displayUsername: username,
  });
}

async function checkProfileAccount(
  request: Request,
  auth: ReturnType<typeof createAuth>,
) {
  const session = await auth.api.getSession({
    request,
    headers: request.headers,
    asResponse: false,
    query: { disableCookieCache: true, disableRefresh: true },
  });
  if (!session) return jsonError('UNAUTHORIZED', 401);
  if (request.headers.get(profileAccountHeader) !== session.user.id) {
    return jsonError('PROFILE_ACCOUNT_CHANGED', 409);
  }
  return null;
}

async function changePassword(
  request: Request,
  auth: ReturnType<typeof createAuth>,
) {
  if (!isJsonRequest(request)) return jsonError('UNSUPPORTED_MEDIA_TYPE', 415);

  const input = passwordChangeSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return jsonError('INVALID_PASSWORD_CHANGE', 400);

  const sessionError = await checkProfileAccount(request, auth);
  if (sessionError) return sessionError;

  const response = await forwardAuthJson(
    request,
    auth,
    '/api/auth/change-password',
    {
      ...input.data,
      revokeOtherSessions: true,
    },
  );
  if (!response.ok) return response;

  // Preserve the replacement session cookie without exposing the token in JSON.
  const headers = new Headers();
  for (const cookie of response.headers.getSetCookie())
    headers.append('Set-Cookie', cookie);
  return Response.json({ status: true }, { headers });
}

async function deleteAccount(request: Request, auth: ReturnType<typeof createAuth>) {
  if (!isJsonRequest(request)) return jsonError('UNSUPPORTED_MEDIA_TYPE', 415);

  const input = accountDeletionSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success) return jsonError('INVALID_ACCOUNT_DELETION', 400);

  const sessionError = await checkProfileAccount(request, auth);
  if (sessionError) return sessionError;

  return forwardAuthJson(request, auth, '/api/auth/delete-user', input.data);
}

export async function handleAuthRequest(
  request: Request,
  auth: ReturnType<typeof createAuth>,
) {
  if (request.method === 'POST') {
    if (!isAllowedAuthOrigin(request, auth.options.baseURL)) {
      return jsonError('INVALID_ORIGIN', 403);
    }
  }

  const path = new URL(request.url).pathname;
  let response: Response;
  if (request.method === 'POST' && path === '/api/auth/sign-up/username') {
    response = await register(request, auth);
  } else if (request.method === 'POST' && path === '/api/auth/update-user') {
    response = await updateUsername(request, auth);
  } else if (request.method === 'POST' && path === '/api/auth/change-password') {
    response = await changePassword(request, auth);
  } else if (request.method === 'POST' && path === '/api/auth/delete-user') {
    response = await deleteAccount(request, auth);
  } else if (
    (request.method === 'GET' && path === '/api/auth/get-session') ||
    (request.method === 'POST' && postPaths.has(path))
  ) {
    response = await auth.handler(request);
  } else {
    return jsonError('NOT_FOUND', 404);
  }

  response.headers.set('Cache-Control', 'no-store');
  return response;
}
