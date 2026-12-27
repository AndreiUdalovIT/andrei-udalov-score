import type { Metadata } from 'next';

import { ProfileAccount } from '@/components/auth/profile-account';

import { ProfileFavoriteTeams } from './profile-favorite-teams';
import { ProfileSettings } from './profile-settings';
import { ThemeCard } from './theme-card';

export const metadata: Metadata = { title: 'Профиль' };

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6 py-8">
      <h1 className="text-h1">Профиль</h1>
      <ProfileAccount />
      <ProfileFavoriteTeams />
      <ThemeCard />
      <ProfileSettings />
    </div>
  );
}
