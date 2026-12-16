import { cookies } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';

import { BrowserTimeZone } from '@/app/(site)/browser-time-zone';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import {
  browserTimeZoneCookie,
  calendarDayFormatter,
  isCalendarDay,
} from '@/lib/football/calendar-day';
import { getTeamSquad } from '@/server/queries/squad';

const positions = [
  { key: 'Goalkeeper', label: 'Вратари' },
  { key: 'Defence', label: 'Защитники' },
  { key: 'Midfield', label: 'Полузащитники' },
  { key: 'Offence', label: 'Нападающие' },
  { key: null, label: 'Позиция не указана' },
] as const;

function playerAge(birthDate: string | null, today: string): number | null {
  if (!isCalendarDay(birthDate) || birthDate > today) return null;

  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return years - Number(today.slice(5) < birthDate.slice(5));
}

export async function TeamSquad({ teamId }: { teamId: number }) {
  let players;
  try {
    players = await getTeamSquad(teamId);
  } catch (error) {
    unstable_rethrow(error);
    console.error('team squad could not be loaded');
    return <ErrorState title="Не удалось загрузить состав команды" />;
  }

  if (players.length === 0)
    return <EmptyState title="Состав команды пока недоступен" />;

  const stored = (await cookies()).get(browserTimeZoneCookie)?.value;
  await connection();
  const today = calendarDayFormatter(stored).format(new Date());
  const byPosition = Map.groupBy(
    players,
    ({ position }) => positions.find(({ key }) => key === position)?.key ?? null,
  );

  return (
    <section aria-labelledby="team-squad-heading" className="space-y-3">
      <BrowserTimeZone stored={stored} />
      <h2 id="team-squad-heading" className="text-h2 font-semibold">
        Состав
      </h2>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {positions.map(({ key, label }) => {
          const group = byPosition.get(key);
          if (!group) return null;

          return (
            <div key={label} className="rounded-lg border border-border bg-card">
              <div
                className="flex items-center justify-between gap-3 border-b
                  border-border px-4 py-3"
              >
                <h3 className="text-body font-semibold">{label}</h3>
                <span
                  aria-hidden="true"
                  className="w-14 shrink-0 text-center text-body-sm
                    text-muted-foreground"
                >
                  Возраст
                </span>
              </div>
              <ul aria-label={label} className="divide-y divide-border">
                {group.map(({ id, name, dateOfBirth }) => {
                  const age = playerAge(dateOfBirth, today);
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <span className="min-w-0 text-body wrap-anywhere">{name}</span>
                      <span
                        className="w-14 shrink-0 text-center text-body-sm
                          text-muted-foreground tabular-nums"
                      >
                        {age === null ? (
                          <>
                            <span className="sr-only">Возраст не указан</span>
                            <span aria-hidden="true">—</span>
                          </>
                        ) : (
                          <>
                            <span className="sr-only">Возраст </span>
                            {age}
                          </>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
