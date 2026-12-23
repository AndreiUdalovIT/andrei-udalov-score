'use client';

import { usernameClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  plugins: [usernameClient()],
  fetchOptions: { timeout: 20000 },
});

type AuthAction = 'sign-in/username' | 'sign-up/username' | 'is-username-available';

export function postAuth(
  action: AuthAction,
  body: { username: string; password?: string },
  signal?: AbortSignal,
) {
  return fetch(`/api/auth/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(20000),
    credentials: 'same-origin',
    cache: 'no-store',
  });
}

export async function authFailure(response: Response, signup: boolean) {
  if (response.status === 429) {
    const seconds = Number(response.headers.get('X-Retry-After'));
    return seconds > 0 && Number.isFinite(seconds)
      ? `Слишком много попыток. Попробуйте через ${Math.ceil(seconds)} сек.`
      : 'Слишком много попыток. Попробуйте позже.';
  }

  const body: { code?: string } | null = await response.json().catch(() => null);
  if (!signup && response.status === 401) return 'Неверный никнейм или пароль.';
  if (signup && body?.code === 'USERNAME_IS_ALREADY_TAKEN') {
    return 'Этот никнейм уже занят.';
  }
  if (signup && body?.code === 'INVALID_REGISTRATION') {
    return 'Проверьте никнейм и пароль.';
  }

  return 'Не удалось выполнить запрос. Попробуйте ещё раз.';
}
