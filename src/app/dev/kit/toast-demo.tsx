'use client';

import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

export function ToastDemo() {
  return (
    <Button
      variant="outline"
      onClick={() =>
        toast('«Inter» убран из избранного', {
          duration: 5000,
          action: { label: 'Вернуть', onClick: () => {} },
        })
      }
    >
      Toast
    </Button>
  );
}
