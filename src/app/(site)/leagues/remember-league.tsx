'use client';

import { useEffect } from 'react';

import { lastLeagueCookie } from '@/lib/config/competitions';

export function RememberLeague({ slug }: { slug: string }) {
  useEffect(() => {
    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${lastLeagueCookie}=${slug}; path=/leagues; max-age=31536000; samesite=lax${secure}`;
  }, [slug]);

  return null;
}
