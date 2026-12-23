'use client';

import type { MouseEvent } from 'react';

import { useAuth } from '@/components/auth/auth-provider';
import { isNavActive, tabBarNav } from '@/lib/config/nav';
import { cn } from '@/lib/utils';

import { SectionLink } from './section-link';
import { withPathname } from './with-pathname';

type TabBarProps = {
  signedIn: boolean;
  openAuth: (event: MouseEvent<HTMLElement>) => void;
};

/**
 * Bottom navigation below 1024px. Sticky rather than fixed: it is the last
 * block of the page, so it pins to the screen bottom yet never covers the
 * footer. The bottom padding clears the iPhone home indicator.
 */
const BottomTabBarWithPath = withPathname<TabBarProps>(function BottomTabBarView({
  signedIn,
  openAuth,
  pathname,
}: TabBarProps & { pathname: string | null }) {
  return (
    <nav
      aria-label="Разделы"
      className="sticky bottom-0 z-20 grid grid-cols-5 border-t bg-background
        pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {tabBarNav(signedIn).map((item) => {
        // `null` path — the build-time fallback: nothing is highlighted.
        const active = pathname !== null && isNavActive(item.href, pathname);
        const className = cn(
          `flex h-16 flex-col items-center justify-center gap-1 text-micro
          outline-none focus-visible:ring-3 focus-visible:ring-ring/50
          focus-visible:ring-inset`,
          active
            ? 'font-semibold text-primary'
            : 'font-medium text-muted-foreground',
        );
        const content = (
          <>
            <span
              aria-hidden="true"
              className={cn(
                'grid h-6 w-10 place-items-center rounded-full',
                active && 'bg-primary-soft',
              )}
            >
              <item.icon className="size-5" strokeWidth={active ? 2 : 1.75} />
            </span>
            {item.label}
          </>
        );
        if (!signedIn && item.href === '/profile') {
          return (
            <button
              key={item.label}
              type="button"
              className={cn(className, 'cursor-pointer')}
              onClick={openAuth}
              aria-current={active ? 'page' : undefined}
            >
              {content}
            </button>
          );
        }
        return (
          <SectionLink
            key={item.label}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={className}
          >
            {content}
          </SectionLink>
        );
      })}
    </nav>
  );
});

export function BottomTabBar() {
  const { username, openAuth } = useAuth();
  return <BottomTabBarWithPath signedIn={username !== null} openAuth={openAuth} />;
}
