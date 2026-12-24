'use client';

import { useId } from 'react';

import type { ThemeSyncStatus } from '@/lib/account/theme-preferences';

import {
  type ThemeName,
  ThemeSwitcher,
  useThemeChoice,
} from '@/components/common/theme-switcher';

function describe(
  theme: ThemeName | null,
  dark: boolean | null,
  status: ThemeSyncStatus,
) {
  // A non-breaking space holds the line until hydration, so nothing jumps.
  if (theme === null) return ' ';
  if (status === 'loading' || status === 'saving') return 'Синхронизация темы…';
  if (status === 'error') return 'Не удалось синхронизировать тему.';
  if (theme === 'system') {
    return `как в настройках устройства — сейчас ${dark ? 'тёмная' : 'светлая'}`;
  }
  return status === 'ready'
    ? 'сохраняется в аккаунте'
    : 'сохраняется в этом браузере';
}

/**
 * «Тема» card from the profile mockup. Guests get it too: on phones the
 * header has no theme toggle, and the auth sheet links here.
 */
export function ThemeCard() {
  const { theme, dark, status, refresh } = useThemeChoice();
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border
        bg-card p-4 lg:p-5"
    >
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
        <h2 id={headingId} className="text-h3">
          Тема
        </h2>
        <p className="text-body-sm text-muted-foreground" role="status">
          {describe(theme, dark, status)}
        </p>
        {status === 'error' && (
          <button
            type="button"
            className="w-fit cursor-pointer rounded-sm text-body-sm font-medium
              text-primary hover:underline focus-visible:outline-2
              focus-visible:outline-ring"
            onClick={refresh}
          >
            Повторить
          </button>
        )}
      </div>
      {/* Full width with equal segments on phones, as wide as needed from 1024. */}
      <ThemeSwitcher className="w-full *:flex-1 lg:w-max" />
    </section>
  );
}
