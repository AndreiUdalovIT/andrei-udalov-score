import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { siteLinks } from '@/lib/config/site';

const sections = {
  match: { anchor: 'model-pipeline', label: 'Как работает модель' },
  season: { anchor: 'model-season', label: 'Как рассчитан прогноз сезона' },
  accuracy: { anchor: 'model-accuracy', label: 'Как оцениваем точность' },
} as const;

export function MethodologyLink({ section }: { section: keyof typeof sections }) {
  const { anchor, label } = sections[section];
  return (
    <Link
      href={`${siteLinks.methodology}#${anchor}`}
      prefetch={false}
      scroll={false}
      className="inline-flex min-h-9 w-fit max-w-full items-center gap-1 text-body-sm
        font-medium text-primary hover:underline focus-visible:outline-2
        focus-visible:outline-ring"
    >
      {label}
      <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}
