'use client';

import { ArrowLeft, ChevronRight } from 'lucide-react';

import { compareHref } from '@/app/(site)/compare/compare-selection';
import { CommandGroup, CommandItem, CommandShortcut } from '@/components/ui/command';
import { getCompetitionTabs } from '@/lib/config/competition-seasons';
import { competitionConfig } from '@/lib/config/competitions';
import type { SearchResult } from '@/lib/football/search-index';

export function SearchPaletteActions({
  result,
  onNavigate,
  onBack,
}: {
  result: SearchResult;
  onNavigate: (href: string) => void;
  onBack: () => void;
}) {
  const title =
    result.kind === 'team' ? result.shortName : competitionConfig[result.code].label;
  const actions =
    result.kind === 'team'
      ? [
          { label: 'Профиль команды', href: `/teams/${result.id}` },
          { label: 'Матчи', href: `/teams/${result.id}?tab=matches` },
          { label: 'Статистика', href: `/teams/${result.id}?tab=stats` },
          { label: 'Состав', href: `/teams/${result.id}?tab=squad` },
          { label: 'Сравнить с…', href: compareHref({ a: result.id, b: null }) },
        ]
      : getCompetitionTabs(result.code).map(({ label, value }) => ({
          label,
          href: `/leagues/${competitionConfig[result.code].slug}${value === 'table' ? '' : `?tab=${value}`}`,
        }));

  return (
    <CommandGroup heading={`Действия · ${title}`}>
      {actions.map(({ label, href }) => (
        <CommandItem
          key={href}
          value={`action-${href}`}
          onSelect={() => onNavigate(href)}
          className="min-h-11 cursor-pointer gap-3 px-3"
        >
          <span className="flex-1">{label}</span>
          <CommandShortcut>
            <ChevronRight aria-hidden="true" className="size-4" />
          </CommandShortcut>
        </CommandItem>
      ))}
      <CommandItem
        value="back-to-search"
        onSelect={onBack}
        className="min-h-11 cursor-pointer gap-3 px-3 text-muted-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />К результатам
      </CommandItem>
    </CommandGroup>
  );
}
