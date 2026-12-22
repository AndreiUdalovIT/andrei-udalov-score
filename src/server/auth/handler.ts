import 'server-only';

import { randomUUID } from 'node:crypto';

import { registrationSchema } from '@/lib/auth/credentials';

import type { createAuth } from './config';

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

async function register(request: Request, auth: ReturnType<typeof createAuth>) {
  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim();
  if (contentType?.toLowerCase() !== 'application/json') {
    return jsonError('UNSUPPORTED_MEDIA_TYPE', 415);
  }

  const input = registrationSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return jsonError('INVALID_REGISTRATION', 400);

  const { username, password } = input.data;
  const url = new URL(request.url);
  url.pathname = '/api/auth/sign-up/email';
  url.search = '';

  // Use the library's own HTTP handler so CSRF, rate limits and cookies apply.
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.delete('content-encoding');
  return auth.handler(
    new Request(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        username,
        password,
        name: username,
        email: `${randomUUID()}@accounts.invalid`,
      }),
    }),
  );
}

export async function handleAuthRequest(
  request: Request,
  auth: ReturnType<typeof createAuth>,
) {
  if (request.method === 'POST') {
    const origin = request.headers.get('origin');
    const { allowedHosts, protocol } = auth.options.baseURL;
    if (
      request.headers.get('sec-fetch-site') === 'cross-site' ||
      (origin !== null &&
        !allowedHosts.some((host) => origin === `${protocol}://${host}`))
    ) {
      return jsonError('INVALID_ORIGIN', 403);
    }
  }

  const path = new URL(request.url).pathname;
  let response: Response;
  if (request.method === 'POST' && path === '/api/auth/sign-up/username') {
    response = await register(request, auth);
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
