import { cookies } from 'next/headers';
import { Suspense } from 'react';

async function RecoveryProbe() {
  const cookieStore = await cookies();
  if (cookieStore.has('e2e-fail-render')) {
    throw new Error('Simulated page error for Playwright');
  }
  return <h1>Страница восстановлена</h1>;
}

export default function RecoveryProbePage() {
  return (
    <Suspense fallback={null}>
      <RecoveryProbe />
    </Suspense>
  );
}
