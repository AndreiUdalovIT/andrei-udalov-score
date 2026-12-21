import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { SiteShell } from '@/components/layout/site-shell';

import { ToastDemo } from '../toast-demo';

export const metadata: Metadata = {
  title: 'Проверка уведомлений',
  robots: { index: false },
};

export default function ToastDemoPage() {
  if (process.env.VERCEL_ENV === 'production') notFound();

  return (
    <SiteShell>
      <div className="space-y-3 py-6">
        <h1 className="text-h1">Проверка уведомлений</h1>
        <ToastDemo />
      </div>
    </SiteShell>
  );
}
