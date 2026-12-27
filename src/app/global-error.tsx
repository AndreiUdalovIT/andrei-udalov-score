'use client';

import { ThemeProvider } from 'next-themes';

import { PageError, type PageErrorProps } from '@/components/layout/page-error';

import './globals.css';

export default function GlobalError(props: PageErrorProps) {
  return (
    <html
      lang="ru"
      className="antialiased [--font-plex-mono:monospace]
        [--font-plex-sans:system-ui]"
      suppressHydrationWarning
    >
      <body className="grid min-h-screen items-center px-4 font-sans">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <main>
            <title>Ошибка загрузки · Udalov Score</title>
            <PageError {...props} />
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
