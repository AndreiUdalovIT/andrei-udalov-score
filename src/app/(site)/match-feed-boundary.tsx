'use client';

import { catchError, type ErrorInfo } from 'next/error';
import { useTransition } from 'react';

import { ErrorState } from '@/components/common/error-state';

function MatchFeedFallback({ title }: { title: string }, { retry }: ErrorInfo) {
  const [retrying, startTransition] = useTransition();

  return (
    <ErrorState
      title={title}
      retrying={retrying}
      onRetry={() => startTransition(retry)}
    />
  );
}

export const MatchFeedBoundary = catchError(MatchFeedFallback);
