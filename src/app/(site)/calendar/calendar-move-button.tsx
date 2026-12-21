import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { isCalendarDay, shiftCalendarDay } from '@/lib/football/calendar-day';

import { calendarHref, type CalendarSelection } from './calendar-selection';

export function CalendarMoveButton({
  selection,
  offset,
  label,
  variant = 'outline',
}: {
  selection: CalendarSelection;
  offset: number;
  label: string;
  variant?: 'outline' | 'ghost';
}) {
  const day = shiftCalendarDay(selection.day, offset);
  const Icon = offset < 0 ? ChevronLeft : ChevronRight;

  return isCalendarDay(day) ? (
    <Button asChild variant={variant} size="icon-lg">
      <Link
        href={calendarHref({ ...selection, day })}
        prefetch={false}
        scroll={false}
        aria-label={label}
      >
        <Icon aria-hidden="true" />
      </Link>
    </Button>
  ) : (
    <Button variant={variant} size="icon-lg" aria-label={label} disabled>
      <Icon aria-hidden="true" />
    </Button>
  );
}
