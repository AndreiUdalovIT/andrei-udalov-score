'use client';

import { ChevronDown, LogOut, User } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { useAuth } from './auth-provider';

export function AccountMenu() {
  const { username, openAuth, signOut, signingOut } = useAuth();

  if (!username)
    return (
      <Button className="cursor-pointer" onClick={openAuth}>
        Войти
      </Button>
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          aria-label={`Аккаунт ${username}`}
          className="max-w-32 cursor-pointer"
        >
          <User aria-hidden="true" />
          <span className="min-w-0 truncate">{username}</span>
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <User aria-hidden="true" />
            Профиль
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={signingOut} onSelect={() => void signOut()}>
          <LogOut aria-hidden="true" />
          Выйти
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
