'use client';

import { useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/client';
import {
  maxPasswordLength,
  minPasswordLength,
  passwordChangeSchema,
  profileAccountHeader,
} from '@/lib/auth/credentials';

const emptyPasswordDraft = {
  currentPassword: '',
  newPassword: '',
  confirmation: '',
};

const passwordFields = [
  {
    key: 'currentPassword',
    label: 'Текущий пароль',
    autoComplete: 'current-password',
  },
  { key: 'newPassword', label: 'Новый пароль', autoComplete: 'new-password' },
  {
    key: 'confirmation',
    label: 'Повторите новый пароль',
    autoComplete: 'new-password',
  },
] as const;

export function ProfilePasswordSettings({ accountId }: { accountId: string }) {
  const id = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<typeof emptyPasswordDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const input = passwordChangeSchema.safeParse({
    currentPassword: draft?.currentPassword,
    newPassword: draft?.newPassword,
  });
  const mismatch = !!draft?.confirmation && draft.newPassword !== draft.confirmation;
  const canSave = input.success && draft?.newPassword === draft?.confirmation;

  function closeForm() {
    setDraft(null);
    setError(null);
    editButton.current?.focus();
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.success || !canSave || saving) return;

    const saveError = 'Не удалось изменить пароль. Попробуйте ещё раз.';
    setSaving(true);
    setError(null);
    try {
      const { error: failure } = await authClient.changePassword(input.data, {
        headers: { [profileAccountHeader]: accountId },
      });

      if (!failure) {
        closeForm();
        setSaved(true);
      } else if (failure.code === 'INVALID_PASSWORD') {
        setError('Текущий пароль неверен.');
      } else if (
        failure.status === 401 ||
        failure.code === 'PROFILE_ACCOUNT_CHANGED'
      ) {
        setError('Сессия изменилась. Войдите в нужный аккаунт и попробуйте снова.');
      } else if (failure.status === 429) {
        setError('Слишком много попыток. Попробуйте позже.');
      } else {
        setError(saveError);
      }
    } catch {
      setError(saveError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 border-t px-4 py-3 lg:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-body-sm font-medium">Пароль</span>
        {saved && (
          <p role="status" className="text-body-sm text-muted-foreground">
            Пароль изменён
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
              setDraft(emptyPasswordDraft);
            }
          }}
        >
          Изменить пароль
        </Button>
      </div>

      {draft !== null && (
        <form
          id={`${id}-form`}
          className="max-w-sm space-y-3"
          onSubmit={savePassword}
        >
          {passwordFields.map(({ key, label, autoComplete }) => (
            <div key={key} className="space-y-1.5">
              <label htmlFor={`${id}-${key}`} className="text-body-sm font-medium">
                {label}
              </label>
              <Input
                id={`${id}-${key}`}
                name={key}
                type="password"
                autoFocus={key === 'currentPassword'}
                autoComplete={autoComplete}
                maxLength={maxPasswordLength}
                value={draft[key]}
                disabled={saving}
                aria-invalid={key === 'confirmation' && mismatch}
                aria-describedby={
                  key === 'newPassword'
                    ? `${id}-rules`
                    : key === 'confirmation' && mismatch
                      ? `${id}-mismatch`
                      : undefined
                }
                onChange={(event) => {
                  setDraft({ ...draft, [key]: event.currentTarget.value });
                  setError(null);
                }}
                className="h-11"
              />
              {key === 'newPassword' && (
                <p id={`${id}-rules`} className="text-caption text-muted-foreground">
                  От {minPasswordLength} до {maxPasswordLength} символов.
                </p>
              )}
              {key === 'confirmation' && mismatch && (
                <p id={`${id}-mismatch`} className="text-caption text-destructive">
                  Новые пароли не совпадают.
                </p>
              )}
            </div>
          ))}
          <p className="text-caption text-muted-foreground">
            После смены пароля на других устройствах потребуется снова войти.
          </p>
          {error && (
            <p role="alert" className="text-body-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" disabled={!canSave || saving}>
              {saving ? 'Сохранение…' : 'Сменить пароль'}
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
  );
}
