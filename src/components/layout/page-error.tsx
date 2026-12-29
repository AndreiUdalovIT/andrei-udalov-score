'use client';

import { LoaderCircle, RotateCw } from 'lucide-react';
import Link from 'next/link';
import { useSyncExternalStore, useTransition } from 'react';

import { Button } from '@/components/ui/button';

import { StatusPage } from './status-page';

export type PageErrorProps = {
  error: unknown;
  retry: () => void;
};

function subscribeToConnection(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

const getConnection = () => navigator.onLine;
const getServerConnection = () => true;

/** Server errors carry a digest that matches the entry in the server logs. */
function errorDigest(error: unknown) {
  return error instanceof Error &&
    'digest' in error &&
    typeof error.digest === 'string'
    ? error.digest
    : null;
}

export function PageError({ error, retry }: PageErrorProps) {
  const online = useSyncExternalStore(
    subscribeToConnection,
    getConnection,
    getServerConnection,
  );
  const [retrying, startTransition] = useTransition();
  const digest = errorDigest(error);

  return (
    <StatusPage
      role="alert"
      code={online ? '500' : undefined}
      title={online ? 'Что-то пошло не так' : 'Нет подключения к интернету'}
      text={
        online
          ? 'Не удалось загрузить страницу. Попробуйте ещё раз.'
          : 'Проверьте подключение и повторите попытку.'
      }
      actions={
        <>
          <Button
            type="button"
            size="lg"
            className="cursor-pointer lg:h-10"
            disabled={!online || retrying}
            onClick={() => startTransition(retry)}
          >
            {retrying ? (
              <LoaderCircle
                aria-hidden="true"
                className="motion-safe:animate-spin"
              />
            ) : (
              <RotateCw aria-hidden="true" />
            )}
            {retrying ? 'Повторяем…' : 'Повторить'}
          </Button>
          <Button size="lg" variant="outline" className="lg:h-10" asChild>
            <Link href="/">На главную</Link>
          </Button>
        </>
      }
      footnote={online && digest && `код ошибки ${digest}`}
    />
  );
}
