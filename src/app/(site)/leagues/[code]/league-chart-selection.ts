import type { StandingsSnapshotSource } from '@/server/db/schema';

export const chartTeamLimit = 4;
export const standingsHistorySources = [
  { value: 'official', label: 'Официальные снимки' },
  { value: 'reconstructed', label: 'Расчётная история API' },
] as const satisfies readonly { value: StandingsSnapshotSource; label: string }[];

export type ChartTeam = { id: number; name: string };
export type ChartSelection = {
  season: number;
  source: StandingsSnapshotSource;
  teamIds: number[];
};

export type ChartQuery = { [name: string]: string | string[] | undefined };

export function selectChartTeams(
  value: ChartQuery['teams'],
  teams: readonly ChartTeam[],
) {
  if (typeof value !== 'string') return [];
  const allowed = new Map(teams.map(({ id }) => [String(id), id]));
  const selected = new Set<number>();
  for (const token of value.split(',')) {
    const id = allowed.get(token);
    if (id !== undefined) selected.add(id);
    if (selected.size === chartTeamLimit) break;
  }
  return [...selected];
}

export function formatChartSeason(year: number) {
  return `${year}/${String(year + 1).slice(-2)}`;
}

export function leagueChartsHref(slug: string, selection: ChartSelection) {
  const params = new URLSearchParams({
    tab: 'charts',
    season: String(selection.season),
    source: selection.source,
  });
  if (selection.teamIds.length > 0) params.set('teams', selection.teamIds.join(','));
  return `/leagues/${slug}?${params}`;
}
