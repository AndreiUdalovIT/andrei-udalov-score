import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';

import { useFavoriteTeams } from '@/lib/football/favorite-teams';
import {
  CHAMPIONS_LEAGUE_FORECAST_ALGORITHM,
  type ChampionsLeagueForecastResult,
} from '@/lib/model/champions-league/forecast';
import {
  snapshotChampionsLeagueKnockout,
  type StoredChampionsLeagueForecast,
} from '@/lib/model/champions-league/knockout-snapshot';
import { CHAMPIONS_LEAGUE_SIMULATION_ALGORITHM } from '@/lib/model/champions-league/simulation';
import {
  LEAGUE_FORECAST_ACCUMULATION_ALGORITHM,
  LEAGUE_POINTS_INTERVAL_METHOD,
} from '@/lib/model/league-forecast-accumulator';
import {
  LEAGUE_SIMULATION_ALGORITHM,
  type LeagueSimulationResult,
} from '@/lib/model/league-simulation';
import { SEASON_LOTS_SAMPLING_ALGORITHM } from '@/lib/model/season-lots-sampler';
import { SEEDED_RANDOM_ALGORITHM } from '@/lib/model/seeded-random';

import { SeasonForecastDataNotes } from './season-forecast-data-notes';
import { SeasonForecastPanel } from './season-forecast-panel';
import {
  SeasonForecastUnavailable,
  SeasonForecastUpdateNotice,
} from './season-forecast-unavailable';

const cutoff = '2026-11-24T12:00:00.000Z';
const arsenalClub = {
  shortName: 'Арсенал',
  crest: 'https://crests.football-data.org/57.png',
};
const input = {
  season: 2026,
  dataCutoffMs: Date.parse(cutoff),
  modelVersion: 'poisson-v1',
  runs: 1_000,
  seed: [1, 2, 3, 4] as const,
  baseline: [],
  fixtures: [],
  sampling: { maxGoals: 64, tailTolerance: 1e-10 },
};
const league: LeagueSimulationResult = {
  algorithm: 'seeded-fixed-rate-league-simulation-v4',
  inputSnapshot: {
    ...input,
    competitionCode: 'PL',
    fixedContext: {
      championsLeagueTieBreaks: [],
      laLigaFairPlay: [],
      ligue1Discipline: [],
      serieAUefaFinalistTeamIds: null,
      serieAPlayOffScenarios: [],
    },
  },
  versions: {
    random: SEEDED_RANDOM_ALGORITHM,
    calendar: 'calendar',
    score: 'score',
    ranking: 'ranking',
    lots: SEASON_LOTS_SAMPLING_ALGORITHM,
    knockout: null,
  },
  lotPolicy: 'simulate-eligible-uniform-lots',
  samplingBounds: { perRun: 0, allRuns: 0 },
  forecast: {
    algorithm: 'complete-league-empirical-summary-v2',
    pointsIntervalMethod: LEAGUE_POINTS_INTERVAL_METHOD,
    competitionCode: 'PL',
    season: 2026,
    runs: input.runs,
    qualificationNote: null,
    teams: [
      {
        teamId: 1,
        expectedPoints: 71.8,
        pointsInterval80: { lower: 67, upper: 76 },
        positionDistribution: [],
        sharedPositionDistribution: [],
        zones: [],
      },
    ],
  },
};
const reachedStage = { probability: 1, count: input.runs };
const championsLeague: ChampionsLeagueForecastResult = {
  algorithm: CHAMPIONS_LEAGUE_FORECAST_ALGORITHM,
  inputSnapshot: input,
  versions: {
    random: SEEDED_RANDOM_ALGORITHM,
    simulation: CHAMPIONS_LEAGUE_SIMULATION_ALGORITHM,
  },
  samplingBounds: { perRun: 0, allRuns: 0 },
  teams: [
    {
      teamId: 1,
      events: {
        playOff: reachedStage,
        directRoundOf16: reachedStage,
        roundOf16: reachedStage,
        quarterFinals: reachedStage,
        semiFinals: reachedStage,
        final: reachedStage,
        champion: { probability: 0.25, count: 250 },
      },
    },
  ],
};

it('displays the published league forecast without local recalculation', () => {
  const { container } = render(
    <SeasonForecastPanel published={league} teamsById={{ 1: arsenalClub }} />,
  );

  const table = screen.getByRole('table', { name: 'Ожидаемые очки' });
  expect(table).toHaveAccessibleDescription(/центральным 80% результатов симуляции/);
  const team = within(table).getByRole('row', { name: /Арсенал/ });
  const crest = team.querySelector('img');
  expect(crest).toHaveAttribute('alt', '');
  expect(decodeURIComponent(crest?.getAttribute('src') ?? '')).toContain(
    arsenalClub.crest,
  );
  expect(
    within(team).getByRole('cell', { name: /71,8.*Диапазон очков от 67 до 76/ }),
  ).toBeVisible();
  expect(container.querySelector('time')).toHaveAttribute('datetime', cutoff);
  expect(within(team).queryByText(/Мало данных/)).toBeNull();

  expect(
    within(table).getByRole('columnheader', { name: 'Опубликовано' }),
  ).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Пересчитать' })).toBeNull();
  expect(
    within(table).queryByRole('columnheader', { name: 'Пересчитано' }),
  ).toBeNull();
});

it('displays old Champions League forecasts', () => {
  render(
    <SeasonForecastPanel
      published={championsLeague}
      teamsById={{ 1: arsenalClub }}
    />,
  );
  const table = screen.getByRole('table', { name: 'Шанс на титул' });
  expect(
    within(table).getByRole('rowheader', { name: 'Арсенал' }).querySelector('img'),
  ).toHaveAttribute('alt', '');
  expect(within(table).getByRole('cell', { name: /25\s*%/ })).toBeVisible();
  expect(screen.queryByRole('combobox', { name: 'Показатель прогноза' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Пересчитать' })).toBeNull();
  expect(screen.queryByText(/не сохранились данные плей-офф/)).toBeNull();
});

it('displays published Champions League forecasts with a knockout snapshot', () => {
  const knockoutSnapshot = snapshotChampionsLeagueKnockout(
    {
      league: {
        homeGoalsPerMatch: 1.4,
        awayGoalsPerMatch: 0.9,
        matchCount: 0,
        effectiveMatchCount: 0,
      },
      teams: [],
    },
    [],
  );
  const published: StoredChampionsLeagueForecast = {
    ...championsLeague,
    knockoutSnapshot,
  };
  render(
    <SeasonForecastPanel published={published} teamsById={{ 1: arsenalClub }} />,
  );

  const table = screen.getByRole('table', { name: 'Шанс на титул' });
  expect(within(table).getByRole('cell', { name: /25\s*%/ })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Пересчитать' })).toBeNull();
  expect(
    within(table).queryByRole('columnheader', { name: 'Пересчитано' }),
  ).toBeNull();
});

it('shows published probability bounds only for affected events', async () => {
  const published: LeagueSimulationResult = {
    ...league,
    algorithm: LEAGUE_SIMULATION_ALGORITHM,
    forecast: {
      ...league.forecast,
      algorithm: LEAGUE_FORECAST_ACCUMULATION_ALGORITHM,
      unresolvedRankingRuns: 1,
      teams: [
        {
          ...league.forecast.teams[0]!,
          positionDistribution: [
            {
              position: 4,
              count: 200,
              probability: 0.2,
              upperBound: { count: 201, probability: 0.201 },
            },
          ],
          zones: [
            {
              from: 1,
              to: 4,
              zone: 'ucl',
              label: 'Лига чемпионов',
              count: 500,
              probability: 0.5,
              upperBound: { count: 501, probability: 0.501 },
            },
            {
              from: 18,
              to: 20,
              zone: 'releg',
              label: 'Вылет в Чемпионшип',
              count: 0,
              probability: 0,
            },
          ],
        },
      ],
    },
  };
  const user = userEvent.setup();
  render(
    <SeasonForecastPanel published={published} teamsById={{ 1: arsenalClub }} />,
  );

  await user.click(screen.getByText('Диапазоны вероятностей'));
  const clubLabel = screen.getByText('Арсенал · 4-е место');
  expect(clubLabel).toBeVisible();
  expect(clubLabel.parentElement?.querySelector('img')).toHaveAttribute('alt', '');
  expect(screen.getByText(/20\s*%–20,1\s*%/)).toBeVisible();
  expect(screen.getByText(/50\s*%–50,1\s*%/)).toBeVisible();
  expect(screen.queryByText(/Вылет в Чемпионшип/)).toBeNull();

  expect(screen.getByRole('table', { name: 'Ожидаемые очки' })).toBeVisible();
});

it('sorts by the selected published zone and displays its probabilities', async () => {
  const baseTeam = league.forecast.teams[0]!;
  const zone = {
    from: 1,
    to: 4,
    zone: 'ucl',
    label: 'Лига чемпионов',
    count: 100,
    probability: 0.1,
    upperBound: { count: 110, probability: 0.11 },
  } as const;
  const chelsea = {
    ...baseTeam,
    teamId: 2,
    expectedPoints: 64,
    zones: [{ ...zone, count: 400, probability: 0.4, upperBound: undefined }],
  };
  const published: LeagueSimulationResult = {
    ...league,
    forecast: {
      ...league.forecast,
      qualificationNote: 'Показана базовая квота по таблице.',
      teams: [
        { ...baseTeam, zones: [zone] },
        chelsea,
        {
          ...baseTeam,
          teamId: 3,
          zones: [{ ...zone, probability: 0, count: 0, upperBound: undefined }],
        },
        { ...baseTeam, teamId: 4, zones: [] },
      ],
    },
  };
  render(
    <SeasonForecastPanel
      published={published}
      teamsById={{
        1: arsenalClub,
        2: { shortName: 'Челси', crest: null },
        3: { shortName: 'Эвертон', crest: null },
        4: { shortName: 'Фулхэм', crest: null },
      }}
    />,
  );

  const user = userEvent.setup();
  const select = screen.getByRole('combobox', { name: 'Показатель прогноза' });
  expect(select).toHaveTextContent('Ожидаемые очки');
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
  try {
    select.focus();
    await user.keyboard('{Enter}{ArrowDown}{Enter}');
  } finally {
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  }

  const table = within(
    screen.getByRole('table', { name: 'Лига чемпионов · места 1–4' }),
  );
  expect(
    table.getAllByRole('rowheader').map((header) => header.textContent),
  ).toEqual(['Челси', 'Арсенал', 'Эвертон', 'Фулхэм']);
  expect(table.getByRole('cell', { name: /10–11\s*%/ })).toBeVisible();
  expect(table.getByRole('cell', { name: /^0\s*%$/ })).toBeVisible();
  expect(table.getByRole('cell', { name: '—' })).toBeVisible();
  expect(screen.getByText('Показана базовая квота по таблице.')).toBeVisible();

  const row = table.getByRole('row', { name: /Челси/ });
  expect(row.querySelector('[data-slot="team-logo-fallback"]')).toHaveAttribute(
    'title',
    'Челси',
  );
  expect(within(row).getByRole('cell', { name: /40\s*%/ })).toBeVisible();
});

it('explains which results and simulations are in the published snapshot', async () => {
  render(
    <SeasonForecastPanel
      published={{
        ...league,
        inputSnapshot: {
          ...league.inputSnapshot,
          fixtures: [
            {
              id: 1,
              homeTeamId: 1,
              awayTeamId: 2,
              kind: 'known-result',
              homeGoals90: 2,
              awayGoals90: 1,
            },
            {
              id: 2,
              homeTeamId: 2,
              awayTeamId: 1,
              kind: 'known-result',
              homeGoals90: 0,
              awayGoals90: 0,
            },
            {
              id: 3,
              homeTeamId: 1,
              awayTeamId: 3,
              kind: 'forecast',
              homeRate90: 1.5,
              awayRate90: 1,
              homeLowData: true,
            },
          ],
        },
      }}
      teamsById={{ 1: arsenalClub }}
    />,
  );
  const arsenal = screen.getByRole('rowheader', { name: /Арсенал/ });
  expect(within(arsenal).getByText('Мало данных дома')).toBeVisible();
  await userEvent.setup().click(screen.getByText('Данные и ограничения'));

  expect(
    within(screen.getByText('Результаты в срезе').parentElement!).getByRole(
      'definition',
    ),
  ).toHaveTextContent(/^2$/);
  expect(
    within(screen.getByText('Матчи в симуляции').parentElement!).getByRole(
      'definition',
    ),
  ).toHaveTextContent(/^1$/);
  expect(screen.getByText(/отдельно для домашних и выездных матчей/)).toBeVisible();
  expect(screen.getByText(/история матчей в Чемпионшипе/)).toBeVisible();
});

it('lists the requirements for a Champions League forecast without sample counts', async () => {
  render(<SeasonForecastDataNotes competitionCode="CL" />);
  await userEvent.setup().click(screen.getByText('Данные и ограничения'));

  expect(screen.getByText(/нужны официальный снимок таблицы/)).toBeVisible();
  expect(screen.getByText(/подтверждённые пары плей-офф/)).toBeVisible();
  expect(screen.queryByText(/Матчи общего этапа в симуляции/)).toBeNull();
  expect(screen.queryByText(/Чемпионшипе/)).toBeNull();
});

it('explains why a Champions League forecast was withheld and shows its cutoff', () => {
  const { container } = render(
    <SeasonForecastUnavailable
      competitionCode="CL"
      failure={{
        reason: 'official-draw-required',
        stage: 'PLAYOFFS',
        dataCutoff: new Date(cutoff),
      }}
    />,
  );
  expect(
    screen.getByText('Нужны подтверждённые пары для стадии «Стыковые матчи».'),
  ).toBeVisible();
  expect(container.querySelector('time')).toHaveAttribute('datetime', cutoff);
});

it('shows why a saved forecast was not updated and the cutoff of the attempt', () => {
  const { container } = render(
    <SeasonForecastUpdateNotice
      failure={{
        reason: 'official-draw-required',
        stage: 'LAST_16',
        dataCutoff: new Date(cutoff),
      }}
    />,
  );
  expect(screen.getByText('Показан предыдущий прогноз')).toBeVisible();
  expect(
    screen.getByText('Нужны подтверждённые пары для стадии «1/8 финала».'),
  ).toBeVisible();
  expect(container.querySelector('time')).toHaveAttribute('datetime', cutoff);
});

it.each([
  { name: 'Ожидаемые очки', forecast: league },
  { name: 'Шанс на титул', forecast: championsLeague },
])(
  'marks a favorite club in the $name ranking without changing its number',
  ({ name, forecast }) => {
    render(
      <SeasonForecastPanel published={forecast} teamsById={{ 1: arsenalClub }} />,
    );
    const table = screen.getByRole('table', { name });
    const row = within(table).getByRole('row', { name: /Арсенал/ });
    try {
      expect(within(row).queryByText('В избранном')).toBeNull();
      act(() => useFavoriteTeams.setState({ hydrated: true, teamIds: [1] }));
      expect(within(row).getByText('В избранном')).toBeInTheDocument();
      expect(within(row).getAllByRole('cell')[0]).toHaveTextContent(/^1$/);
      act(() => {
        useFavoriteTeams.getState().removeTeam(1);
      });
      expect(within(row).queryByText('В избранном')).toBeNull();
    } finally {
      act(() => useFavoriteTeams.setState(useFavoriteTeams.getInitialState()));
    }
  },
);
