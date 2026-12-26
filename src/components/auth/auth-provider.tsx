'use client';

import {
  createContext,
  useContext,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';

import { ThemePreferencesProvider } from '@/components/common/theme-preferences-provider';
import { authClient } from '@/lib/auth/client';

import { AuthDialog } from './auth-dialog';

type AuthContextValue = {
  username: string | null;
  accountId: string | null;
  sessionReady: boolean;
  openAuth: (event: MouseEvent<HTMLElement>) => void;
  signingOut: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required');
  return context;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data, isPending, refetch } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const username = data?.user.username ?? data?.user.name ?? null;
  const accountId = data?.user.id ?? null;

  function openAuth(event: MouseEvent<HTMLElement>) {
    trigger.current = event.currentTarget;
    setOpen(true);
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error('Sign-out failed');
      await refetch();
    } catch {
      toast.error('Не удалось выйти из аккаунта. Попробуйте ещё раз.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AuthContext.Provider
      value={{
        username,
        accountId,
        sessionReady: !isPending,
        openAuth,
        signingOut,
        signOut,
      }}
    >
      <ThemePreferencesProvider accountId={accountId} sessionReady={!isPending}>
        {children}
        {open && (
          <AuthDialog
            onClose={() => setOpen(false)}
            onAuthenticated={async () => {
              await refetch();
              setOpen(false);
            }}
            returnFocus={() => {
              const target = trigger.current;
              if (target?.isConnected) target.focus({ preventScroll: true });
              else
                document.getElementById('content')?.focus({ preventScroll: true });
            }}
          />
        )}
      </ThemePreferencesProvider>
    </AuthContext.Provider>
  );
}
