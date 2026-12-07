'use client';

import { startTransition, useEffect } from 'react';

import { browserTimeZoneCookie } from '@/lib/football/calendar-day';

import { refreshBrowserTimeZone } from './refresh-browser-time-zone';

export function BrowserTimeZone({ stored }: { stored: string | undefined }) {
  useEffect(() => {
    const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone || timeZone === (stored ?? 'UTC')) return;

    const cookie = `${browserTimeZoneCookie}=${encodeURIComponent(timeZone)}`;
    const canReadCookie = () => document.cookie.split(/;\s*/).includes(cookie);
    if (canReadCookie()) return;

    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${cookie}; path=/; max-age=31536000; samesite=lax${secure}`;
    if (canReadCookie()) {
      startTransition(() => {
        void refreshBrowserTimeZone().catch(() => {
          // Navigation can cancel the refresh. The next request will have the cookie.
        });
      });
    }
  }, [stored]);

  return null;
}
