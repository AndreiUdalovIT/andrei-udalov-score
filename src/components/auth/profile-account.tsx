'use client';

import { User } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/common/empty-state';
import { Button } from '@/components/ui/button';

import { useAuth } from './auth-provider';

export function ProfileAccount() {
  const { username, openAuth, signOut, signingOut } = useAuth();

  return (
    <EmptyState
      icon={User}
      title={username ?? 'Гостевой режим'}
      text={
        username
          ? 'Избранные команды и тема сохраняются в аккаунте и синхронизируются между устройствами.'
          : 'Избранное сохраняется в этом браузере. При очистке данных сайта список сбросится.'
      }
      actions={
        <>
          {username ? (
            <Button
              size="lg"
              variant="outline"
              disabled={signingOut}
              onClick={() => void signOut()}
              className="cursor-pointer"
            >
              Выйти
            </Button>
          ) : (
            <Button size="lg" onClick={openAuth} className="cursor-pointer">
              Войти
            </Button>
          )}
          <Button asChild size="lg" variant="outline">
            <Link href={username ? '#profile-favorite-teams' : '/#favorite-teams'}>
              Мои команды
            </Link>
          </Button>
        </>
      }
    />
  );
}
