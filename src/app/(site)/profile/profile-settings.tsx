'use client';

import { Fragment, useId, useRef, useState, type FormEvent } from 'react';

import { useAuth } from '@/components/auth/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/client';
import {
  maxUsernameLength,
  minUsernameLength,
  profileAccountHeader,
  usernameSchema,
} from '@/lib/auth/credentials';

import { ProfileDeleteAccount } from './profile-delete-account';
import { ProfilePasswordSettings } from './profile-password-settings';

export function ProfileSettings() {
  const { accountId, username } = useAuth();
  if (!accountId || !username) return null;

  return (
    <Fragment key={accountId}>
      <AccountSettings accountId={accountId} username={username} />
      <ProfileDeleteAccount accountId={accountId} />
    </Fragment>
  );
}

function AccountSettings({
  accountId,
  username,
}: {
  accountId: string;
  username: string;
}) {
  const id = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const nickname = draft?.trim() ?? '';
  const valid = usernameSchema.safeParse(nickname).success;
  const canSave = valid && nickname.toLowerCase() !== username.toLowerCase();

  function closeForm() {
    setDraft(null);
    setError(null);
    editButton.current?.focus();
  }

  async function saveUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || saving) return;

    setSaving(true);
    setError(null);
    try {
      const { error: failure } = await authClient.updateUser(
        { username: nickname },
        { headers: { [profileAccountHeader]: accountId } },
      );

      if (!failure) {
        closeForm();
        setSaved(true);
      } else if (failure.code === 'USERNAME_IS_ALREADY_TAKEN') {
        setError('Этот никнейм уже занят.');
      } else if (
        failure.status === 401 ||
        failure.code === 'PROFILE_ACCOUNT_CHANGED'
      ) {
        setError('Сессия изменилась. Войдите в нужный аккаунт и попробуйте снова.');
      } else if (failure.status === 429) {
        setError('Слишком много попыток. Попробуйте позже.');
      } else {
        setError('Не удалось сохранить никнейм. Попробуйте ещё раз.');
      }
    } catch {
      setError('Не удалось сохранить никнейм. Попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="overflow-hidden rounded-lg border bg-card"
    >
      <h2 id={`${id}-heading`} className="px-4 pt-4 pb-3 text-h3 lg:px-5">
        Аккаунт
      </h2>
      <div className="space-y-4 border-t px-4 py-3 lg:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-sm font-medium">Никнейм</span>
          {saved && (
            <p role="status" className="text-body-sm text-muted-foreground">
              Никнейм сохранён
            </p>
          )}
          <Button
            ref={editButton}
            type="button"
            variant="outline"
            size="lg"
            aria-expanded={draft !== null}
            aria-controls={draft === null ? undefined : `${id}-form`}
            aria-disabled={saving || undefined}
            onClick={() => {
              if (saving) return;
              if (draft !== null) {
                closeForm();
              } else {
                setSaved(false);
                setDraft(username);
              }
            }}
          >
            Изменить никнейм
          </Button>
        </div>

        {draft !== null && (
          <form
            id={`${id}-form`}
            className="grid max-w-sm gap-4"
            onSubmit={saveUsername}
          >
            <div className="grid gap-2">
              <label htmlFor={`${id}-nickname`} className="text-body-sm font-medium">
                Новый никнейм
              </label>
              <Input
                id={`${id}-nickname`}
                type="text"
                autoFocus
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={maxUsernameLength}
                value={draft}
                disabled={saving}
                aria-invalid={nickname.length > 0 && !valid}
                aria-describedby={`${id}-rules${error ? ` ${id}-error` : ''}`}
                onChange={(event) => {
                  setDraft(event.currentTarget.value);
                  setError(null);
                }}
                className="h-11"
              />
              <p id={`${id}-rules`} className="text-caption text-muted-foreground">
                От {minUsernameLength} до {maxUsernameLength} символов. Латинские
                буквы, цифры и знак подчёркивания.
              </p>
            </div>
            {error && (
              <p
                id={`${id}-error`}
                role="alert"
                className="text-body-sm text-destructive"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg" disabled={!canSave || saving}>
                {saving ? 'Сохранение…' : 'Сохранить'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={saving}
                onClick={closeForm}
              >
                Отмена
              </Button>
            </div>
          </form>
        )}
      </div>
      <ProfilePasswordSettings accountId={accountId} />
    </section>
  );
}
