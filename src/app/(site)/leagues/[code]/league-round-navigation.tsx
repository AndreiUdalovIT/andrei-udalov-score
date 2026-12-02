'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function LeagueRoundNavigation({
  slug,
  rounds,
  selectedRound,
}: {
  slug: string;
  rounds: readonly number[];
  selectedRound: number;
}) {
  const router = useRouter();
  const index = rounds.indexOf(selectedRound);
  const previous = rounds[index - 1];
  const next = rounds[index + 1];

  function openRound(round: number | undefined) {
    if (round !== undefined) {
      router.push(`/leagues/${slug}?tab=matches&round=${round}`, { scroll: false });
    }
  }

  return (
    <nav aria-label="Выбор тура" className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        aria-label="Предыдущий тур"
        disabled={previous === undefined}
        onClick={() => openRound(previous)}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Select
        value={String(selectedRound)}
        onValueChange={(value) => openRound(Number(value))}
      >
        <SelectTrigger aria-label="Тур" className="min-h-11 w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {rounds.map((round) => (
            <SelectItem key={round} value={String(round)}>
              Тур {round}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        aria-label="Следующий тур"
        disabled={next === undefined}
        onClick={() => openRound(next)}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  );
}
