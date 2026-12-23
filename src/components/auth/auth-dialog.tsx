import { Eye, EyeOff, LockKeyhole, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { SegmentedControl } from '@/components/common/segmented-control';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { authFailure, postAuth } from '@/lib/auth/client';
import {
  maxPasswordLength,
  maxUsernameLength,
  passwordSchema,
  usernameSchema,
} from '@/lib/auth/credentials';

import { useAuthDialogViewport } from './use-auth-dialog-viewport';

const modes = [
  { value: 'login', label: 'Вход' },
  { value: 'signup', label: 'Регистрация' },
] as const;

type Mode = (typeof modes)[number]['value'];
type Availability = 'available' | 'taken' | 'error';

export function AuthDialog({
  onClose,
  onAuthenticated,
  returnFocus,
}: {
  onClose: () => void;
  onAuthenticated: () => Promise<void>;
  returnFocus: () => void;
}) {
  const viewportRef = useAuthDialogViewport();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<{
    username: string;
    result: Availability;
  } | null>(null);

  const signup = mode === 'signup';
  const validUsername = usernameSchema.safeParse(username).success;
  const validPassword = passwordSchema.safeParse(password).success;
  const mismatch = signup && repeat.length > 0 && repeat !== password;
  const availability = checked?.username === username ? checked.result : null;

  useEffect(() => {
    if (!signup || !validUsername) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      let result: Availability = 'error';
      try {
        const response = await postAuth(
          'is-username-available',
          { username },
          controller.signal,
        );
        if (response.ok) {
          const body: { available: boolean } = await response.json();
          result = body.available ? 'available' : 'taken';
        }
      } catch {
        // The form can still submit: the server checks uniqueness atomically.
      }
      if (!controller.signal.aborted) setChecked({ username, result });
    }, 500);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [signup, validUsername, username]);

  function changeMode(next: Mode) {
    if (busy) return;
    setMode(next);
    setPassword('');
    setRepeat('');
    setRevealed(false);
    setChecked(null);
    setError(null);
  }

  const canSubmit =
    validUsername &&
    validPassword &&
    (!signup || (repeat === password && availability !== 'taken')) &&
    !busy;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const response = await postAuth(
        signup ? 'sign-up/username' : 'sign-in/username',
        { username, password },
      );
      if (!response.ok) {
        setError(await authFailure(response, signup));
        return;
      }
      await onAuthenticated();
    } catch {
      setError('Не удалось выполнить запрос. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  const usernameHint = !signup
    ? null
    : !username || !validUsername
      ? '3–20 символов: латинские буквы, цифры и «_».'
      : availability === 'available'
        ? 'Никнейм свободен.'
        : availability === 'taken'
          ? 'Этот никнейм уже занят.'
          : availability === 'error'
            ? 'Не удалось проверить никнейм. Проверим при регистрации.'
            : 'Проверяем доступность…';

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        ref={viewportRef}
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const desktopWithMouse =
            window.matchMedia('(min-width: 1024px)').matches &&
            !window.matchMedia('(any-pointer: coarse)').matches &&
            navigator.maxTouchPoints === 0;
          const target = desktopWithMouse ? inputRef.current : titleRef.current;
          target?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus();
        }}
        className="top-auto bottom-[var(--auth-dialog-bottom,0px)] left-0 flex
          max-h-[min(90dvh,var(--auth-dialog-max-height,90dvh))] max-w-none
          translate-x-0 translate-y-0 flex-col gap-4 overflow-y-auto
          overscroll-contain rounded-t-xl rounded-b-none p-5
          pb-[calc(1.25rem+env(safe-area-inset-bottom))] *:shrink-0 sm:max-w-none
          lg:top-[var(--auth-dialog-center,50%)] lg:bottom-auto lg:left-1/2
          lg:max-w-md lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-xl lg:p-6
          data-open:animate-none data-closed:animate-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <DialogTitle
              ref={titleRef}
              tabIndex={-1}
              className="text-h2 outline-none"
            >
              {signup ? 'Создать аккаунт' : 'Войти в аккаунт'}
            </DialogTitle>
            <DialogDescription>
              {signup
                ? 'Только никнейм и пароль — без почты и телефона.'
                : 'Войдите с никнеймом и паролем.'}
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button
              type="button"
              size="icon-lg"
              variant="ghost"
              disabled={busy}
              aria-label="Закрыть"
              className="-mt-2 -mr-2 cursor-pointer"
            >
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </div>

        <SegmentedControl
          options={modes}
          value={mode}
          onChange={changeMode}
          label="Вход или регистрация"
          className="w-full *:flex-1"
        />

        {error && (
          <p
            role="alert"
            className="rounded-md border border-loss/30 bg-loss/10 p-3 text-body-sm
              text-loss"
          >
            {error}
          </p>
        )}

        <form className="flex flex-col gap-3.5" onSubmit={submit}>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-username`} className="text-body-sm font-medium">
              Никнейм
            </label>
            <Input
              ref={inputRef}
              id={`${id}-username`}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setChecked(null);
                setError(null);
              }}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={maxUsernameLength}
              required
              disabled={busy}
              aria-invalid={
                signup &&
                username.length > 0 &&
                (!validUsername || availability === 'taken')
              }
              aria-describedby={signup ? `${id}-username-hint` : undefined}
              className="h-11 md:text-base lg:text-sm any-pointer-coarse:text-base"
            />
            {usernameHint && (
              <p
                id={`${id}-username-hint`}
                aria-live="polite"
                className={
                  availability === 'available'
                    ? 'text-caption text-win'
                    : availability === 'taken' || (username && !validUsername)
                      ? 'text-caption text-loss'
                      : 'text-caption text-muted-foreground'
                }
              >
                {usernameHint}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${id}-password`} className="text-body-sm font-medium">
              Пароль
            </label>
            <div className="relative">
              <Input
                id={`${id}-password`}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
                type={revealed ? 'text' : 'password'}
                autoComplete={signup ? 'new-password' : 'current-password'}
                maxLength={maxPasswordLength}
                required
                disabled={busy}
                aria-describedby={signup ? `${id}-password-hint` : undefined}
                className="h-11 pr-12 md:text-base lg:text-sm
                  any-pointer-coarse:text-base"
              />
              <Button
                type="button"
                size="icon-lg"
                variant="ghost"
                aria-label={revealed ? 'Скрыть пароль' : 'Показать пароль'}
                onClick={() => setRevealed(!revealed)}
                className="absolute inset-y-0 right-0 cursor-pointer"
              >
                {revealed ? (
                  <EyeOff aria-hidden="true" />
                ) : (
                  <Eye aria-hidden="true" />
                )}
              </Button>
            </div>
            {signup && (
              <p
                id={`${id}-password-hint`}
                className="text-caption text-muted-foreground"
              >
                Не короче 8 символов.
              </p>
            )}
          </div>

          {signup && (
            <div className="space-y-1.5">
              <label htmlFor={`${id}-repeat`} className="text-body-sm font-medium">
                Повторите пароль
              </label>
              <Input
                id={`${id}-repeat`}
                value={repeat}
                onChange={(event) => setRepeat(event.target.value)}
                type={revealed ? 'text' : 'password'}
                autoComplete="new-password"
                maxLength={maxPasswordLength}
                required
                disabled={busy}
                aria-invalid={mismatch}
                aria-describedby={mismatch ? `${id}-repeat-hint` : undefined}
                className="h-11 md:text-base lg:text-sm any-pointer-coarse:text-base"
              />
              {mismatch && (
                <p id={`${id}-repeat-hint`} className="text-caption text-loss">
                  Пароли не совпадают.
                </p>
              )}
            </div>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={!canSubmit}
            className="w-full cursor-pointer"
          >
            {busy ? 'Подождите…' : signup ? 'Создать аккаунт' : 'Войти'}
          </Button>
        </form>

        {signup ? (
          <p className="flex items-start gap-2 text-caption text-muted-foreground">
            <LockKeyhole aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              <strong className="text-foreground">
                Восстановить пароль нельзя — сохраните его.
              </strong>{' '}
              Почты в аккаунте нет, поэтому сбросить пароль некуда.
            </span>
          </p>
        ) : (
          <p className="text-caption text-muted-foreground">
            Нет аккаунта?{' '}
            <button
              type="button"
              disabled={busy}
              onClick={() => changeMode('signup')}
              className="cursor-pointer rounded-sm font-semibold text-primary
                hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              Зарегистрироваться
            </button>
          </p>
        )}

        <div className="space-y-3 border-t pt-3 lg:hidden">
          <ThemeSwitcher className="w-full *:flex-1" />
          <Link
            href="/profile"
            onClick={(event) => {
              if (busy) event.preventDefault();
              else onClose();
            }}
            className="text-caption text-primary hover:underline"
          >
            Настройки профиля
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
