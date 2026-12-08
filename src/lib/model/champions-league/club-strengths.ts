import type { SiteCompetitionCode } from '@/lib/config/competitions';

import type { ExpectedGoals } from '../expected-goals';
import { selectTrainingMatches, type TrainingMatch } from '../matches';

export type ClubStrengthMatch = TrainingMatch & { competitionCode: string };

type ClubEffect = {
  logRate: number;
  goals: number;
  expected: number;
  multiplier: number;
  recentGoals: number;
  recentExpected: number;
};

type VenueEffect = {
  logRate: number;
  goals: number;
  weight: number;
  expected: number;
};

type GoalObservation = {
  attack: ClubEffect;
  defence: ClubEffect;
  venue: VenueEffect;
  goals: number;
  weight: number;
  recentWeight: number;
  fitted: number;
};

const millisecondsPerDay = 86_400_000;
export const championsLeagueClubStrengthSettings = {
  longHalfLifeDays: 365,
  recentHalfLifeDays: 90,
  recentWindowDays: 180,
  clubPenalty: 1,
  recentPriorGoals: 15,
  recentFormWeight: 1.5,
  championsLeagueWeight: 3,
};

const {
  recentHalfLifeDays,
  recentWindowDays,
  recentPriorGoals,
  championsLeagueWeight,
} = championsLeagueClubStrengthSettings;
const maxFittingIterations = 60;
const fittingTolerance = 1e-5;

function weightByAge(ageDays: number, halfLifeDays: number) {
  return 2 ** (-ageDays / halfLifeDays);
}

function boundedStep(step: number) {
  return Math.max(-0.7, Math.min(0.7, step));
}

function createClubEffect(): ClubEffect {
  return {
    logRate: 0,
    goals: 0,
    expected: 0,
    multiplier: 1,
    recentGoals: recentPriorGoals,
    recentExpected: recentPriorGoals,
  };
}

function createVenueEffect(): VenueEffect {
  return { logRate: 0, goals: 0, weight: 0, expected: 0 };
}

function getOrCreate<Key, Value>(
  entries: Map<Key, Value>,
  key: Key,
  create: () => Value,
) {
  const existing = entries.get(key);
  if (existing !== undefined) return existing;

  const value = create();
  entries.set(key, value);
  return value;
}

function updateClubEffect(effect: ClubEffect, clubPenalty: number) {
  const step = boundedStep(
    (effect.goals - effect.expected - clubPenalty * effect.logRate) /
      (effect.expected + clubPenalty),
  );
  effect.logRate += step;
  effect.multiplier = Math.exp(step);
  return Math.abs(step);
}

function goalRate(attack: ClubEffect, defence: ClubEffect, venue: VenueEffect) {
  return Math.exp(venue.logRate + attack.logRate + defence.logRate);
}

export const domesticLeagueClubStrengthSettings = {
  longHalfLifeDays: 730,
  recentFormWeight: 0,
  clubPenalty: 1,
};

type ClubStrengthForecast = (
  homeTeamId: number,
  awayTeamId: number,
) => Pick<ExpectedGoals, 'home' | 'away'> | null;

type ClubStrengthSettings = Readonly<{
  longHalfLifeDays: number;
  recentFormWeight: number;
  clubPenalty: number;
}>;

export function fitChampionsLeagueClubStrengths(
  matches: readonly ClubStrengthMatch[],
  cutoff: Date,
): ClubStrengthForecast {
  return fitClubStrengths(
    matches,
    cutoff,
    'CL',
    championsLeagueClubStrengthSettings,
  );
}

/** Fit attack and defence against opponents from the same domestic league. */
export function fitDomesticLeagueClubStrengths(
  matches: readonly ClubStrengthMatch[],
  cutoff: Date,
  competitionCode: Exclude<SiteCompetitionCode, 'CL'>,
): ClubStrengthForecast {
  return fitClubStrengths(
    matches.filter((match) => match.competitionCode === competitionCode),
    cutoff,
    competitionCode,
    domesticLeagueClubStrengthSettings,
  );
}

function fitClubStrengths(
  matches: readonly ClubStrengthMatch[],
  cutoff: Date,
  competitionCode: SiteCompetitionCode,
  { longHalfLifeDays, recentFormWeight, clubPenalty }: ClubStrengthSettings,
): ClubStrengthForecast {
  const teams = new Map<number, { attack: ClubEffect; defence: ClubEffect }>();
  const competitions = new Map<string, { home: VenueEffect; away: VenueEffect }>();
  const observations: GoalObservation[] = [];
  const available = new Set(selectTrainingMatches(matches, cutoff));

  for (const match of matches) {
    if (!available.has(match)) continue;

    const ageDays =
      (cutoff.getTime() - match.utcDate.getTime()) / millisecondsPerDay;
    const isChampionsLeague = match.competitionCode === 'CL';
    const venue = getOrCreate(competitions, match.competitionCode, () => ({
      home: createVenueEffect(),
      away: createVenueEffect(),
    }));
    const createClub = () => ({
      attack: createClubEffect(),
      defence: createClubEffect(),
    });
    const home = getOrCreate(teams, match.homeTeamId, createClub);
    const away = getOrCreate(teams, match.awayTeamId, createClub);
    const weight =
      weightByAge(ageDays, longHalfLifeDays) *
      (isChampionsLeague ? championsLeagueWeight : 1);
    const recentWeight =
      recentFormWeight > 0 && !isChampionsLeague && ageDays <= recentWindowDays
        ? weightByAge(ageDays, recentHalfLifeDays)
        : 0;

    observations.push(
      {
        attack: home.attack,
        defence: away.defence,
        venue: venue.home,
        goals: match.homeGoals90,
        weight,
        recentWeight,
        fitted: 0,
      },
      {
        attack: away.attack,
        defence: home.defence,
        venue: venue.away,
        goals: match.awayGoals90,
        weight,
        recentWeight,
        fitted: 0,
      },
    );
  }

  const targetLeague = competitions.get(competitionCode);
  if (targetLeague === undefined) return () => null;

  const venues = Array.from(competitions.values()).flatMap(({ home, away }) => [
    home,
    away,
  ]);
  for (const row of observations) {
    const weightedGoals = row.goals * row.weight;
    row.attack.goals += weightedGoals;
    row.defence.goals += weightedGoals;
    row.venue.goals += weightedGoals;
    row.venue.weight += row.weight;
  }

  for (const venue of venues) {
    venue.logRate = Math.log((venue.goals + 1) / (venue.weight + 1));
  }

  // Alternate regularized Poisson updates for attack, defence and the venue averages.
  for (let iteration = 0; iteration < maxFittingIterations; iteration++) {
    for (const team of teams.values()) {
      team.attack.expected = 0;
      team.defence.expected = 0;
    }
    for (const venue of venues) venue.expected = 0;

    for (const row of observations) {
      row.fitted = row.weight * goalRate(row.attack, row.defence, row.venue);
      row.attack.expected += row.fitted;
    }

    let largestStep = 0;
    for (const { attack } of teams.values()) {
      largestStep = Math.max(largestStep, updateClubEffect(attack, clubPenalty));
    }

    for (const row of observations) {
      row.fitted *= row.attack.multiplier;
      row.defence.expected += row.fitted;
    }
    for (const { defence } of teams.values()) {
      largestStep = Math.max(largestStep, updateClubEffect(defence, clubPenalty));
    }

    for (const row of observations) {
      row.venue.expected += row.fitted * row.defence.multiplier;
    }
    for (const venue of venues) {
      const step = boundedStep(Math.log((venue.goals + 1) / (venue.expected + 1)));
      venue.logRate += step;
      largestStep = Math.max(largestStep, Math.abs(step));
    }

    if (iteration >= 9 && largestStep < fittingTolerance) break;
  }

  for (const row of observations) {
    if (row.recentWeight === 0) continue;
    const weightedGoals = row.recentWeight * row.goals;
    const weightedExpectedGoals =
      row.recentWeight * goalRate(row.attack, row.defence, row.venue);
    row.attack.recentGoals += weightedGoals;
    row.defence.recentGoals += weightedGoals;
    row.attack.recentExpected += weightedExpectedGoals;
    row.defence.recentExpected += weightedExpectedGoals;
  }

  const forecastGoals = (
    attack: ClubEffect,
    defence: ClubEffect,
    venue: VenueEffect,
  ) => {
    const attackForm = attack.recentGoals / attack.recentExpected;
    const defenceForm = defence.recentGoals / defence.recentExpected;
    return (
      goalRate(attack, defence, venue) *
      (attackForm * defenceForm) ** recentFormWeight
    );
  };

  return (homeTeamId, awayTeamId) => {
    const home = teams.get(homeTeamId);
    const away = teams.get(awayTeamId);
    if (home === undefined || away === undefined || home === away) return null;

    return {
      home: forecastGoals(home.attack, away.defence, targetLeague.home),
      away: forecastGoals(away.attack, home.defence, targetLeague.away),
    };
  };
}
