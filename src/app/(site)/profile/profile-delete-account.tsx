'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { AlertDialog } from 'radix-ui';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth/client';
import {
  maxPasswordLength,
  passwordSchema,
  profileAccountHeader,
} from '@/lib/auth/credentials';

export function ProfileDeleteAccount({ accountId }: { accountId: string }) {
  const id = useId();
  const deleted = useRef(false);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canDelete = passwordSchema.safeParse(password).success;

  function changeOpen(nextOpen: boolean) {
    if (deleting) return;
    if (!nextOpen) {
      setPassword('');
      setError(null);
    }
    setOpen(nextOpen);
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canDelete || deleting) return;

    const deleteError = 'Не удалось удалить аккаунт. Попробуйте ещё раз.';
    setDeleting(true);
    setError(null);
    try {
      const { data, error: failure } = await authClient.deleteUser(
        { password },
        { headers: { [profileAccountHeader]: accountId } },
      );

      if (data?.success) {
        deleted.current = true;
        setPassword('');
        setOpen(false);
        toast.success('Аккаунт удалён.');
      } else if (failure?.code === 'INVALID_PASSWORD') {
        setError('Текущий пароль неверен.');
      } else if (
        failure?.status === 401 ||
        failure?.code === 'PROFILE_ACCOUNT_CHANGED'
      ) {
        setError('Сессия изменилась. Войдите в нужный аккаунт и попробуйте снова.');
      } else if (failure?.status === 429) {
        setError('Слишком много попыток. Попробуйте позже.');
      } else {
        setError(deleteError);
      }
    } catch {
      setError(deleteError);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border
        border-destructive/30 bg-card p-4 lg:p-5"
    >
      <div className="min-w-0 flex-[1_1_16rem] space-y-0.5">
        <h2 id={`${id}-heading`} className="text-h3">
          Удаление аккаунта
        </h2>
        <p className="text-body-sm text-muted-foreground">
          Никнейм, избранные команды и тема аккаунта будут удалены навсегда.
        </p>
      </div>

      <AlertDialog.Root open={open} onOpenChange={changeOpen}>
        <AlertDialog.Trigger asChild>
          <Button type="button" variant="destructive" size="lg">
            Удалить аккаунт
          </Button>
        </AlertDialog.Trigger>

        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-overlay" />
          <AlertDialog.Content
            className="fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)]
              w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4
              overflow-y-auto rounded-xl bg-popover p-4 text-popover-foreground
              shadow-lg ring-1 ring-foreground/10 outline-none"
            onEscapeKeyDown={(event) => {
              if (deleting) event.preventDefault();
            }}
            onCloseAutoFocus={(event) => {
              if (!deleted.current) return;
              event.preventDefault();
              document.getElementById('content')?.focus({ preventScroll: true });
            }}
          >
            <div className="space-y-2">
              <AlertDialog.Title className="text-h3">
                Удалить аккаунт?
              </AlertDialog.Title>
              <AlertDialog.Description className="text-body-sm text-muted-foreground">
                Аккаунт нельзя будет восстановить. Вход завершится на всех
                устройствах. Введите текущий пароль для подтверждения.
              </AlertDialog.Description>
            </div>

            <form method="post" className="space-y-4" onSubmit={deleteAccount}>
              <div className="space-y-1.5">
                <label
                  htmlFor={`${id}-password`}
                  className="text-body-sm font-medium"
                >
                  Текущий пароль
                </label>
                <Input
                  id={`${id}-password`}
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  maxLength={maxPasswordLength}
                  value={password}
                  disabled={deleting}
                  aria-describedby={error ? `${id}-error` : undefined}
                  onChange={(event) => {
                    setPassword(event.currentTarget.value);
                    setError(null);
                  }}
                  className="h-11"
                />
                {error && (
                  <p
                    id={`${id}-error`}
                    role="alert"
                    className="text-body-sm text-destructive"
                  >
                    {error}
                  </p>
                )}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <AlertDialog.Cancel asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    disabled={deleting}
                  >
                    Отмена
                  </Button>
                </AlertDialog.Cancel>
                <Button
                  type="submit"
                  variant="destructive"
                  size="lg"
                  disabled={!canDelete || deleting}
                >
                  {deleting ? 'Удаление…' : 'Удалить навсегда'}
                </Button>
              </div>
            </form>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
