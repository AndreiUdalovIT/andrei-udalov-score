'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { browserTimeZoneCookie } from '@/lib/football/calendar-day';

export function BrowserTimeZone({ stored }: { stored: string | undefined }) {
  const router = useRouter();

  useEffect(() => {
    const timeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone || timeZone === (stored ?? 'UTC')) return;

    const cookie = `${browserTimeZoneCookie}=${encodeURIComponent(timeZone)}`;
    const canReadCookie = () => document.cookie.split(/;\s*/).includes(cookie);
    if (canReadCookie()) return;

    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${cookie}; path=/; max-age=31536000; samesite=lax${secure}`;
    if (canReadCookie()) router.refresh();
  }, [router, stored]);

  return null;
}
