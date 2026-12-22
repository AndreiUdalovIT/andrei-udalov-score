import type { Metadata } from 'next';
import { User } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';

import { ThemeCard } from './theme-card';

export const metadata: Metadata = { title: 'Профиль' };

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6 py-8">
      <h1 className="text-h1">Профиль</h1>
      <EmptyState
        icon={User}
        title="Гостевой режим"
        text="Избранное сохраняется в этом браузере. При очистке данных сайта список сбросится. Вход и синхронизация между устройствами появятся позже."
        actions={
          <Button asChild size="lg" variant="outline">
            <Link href="/#favorite-teams">Мои команды</Link>
          </Button>
        }
      />
      <ThemeCard />
    </div>
  );
}
