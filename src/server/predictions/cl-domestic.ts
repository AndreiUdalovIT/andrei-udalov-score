import 'server-only';
import { and, eq, inArray, lt } from 'drizzle-orm';
import { strengthModelOptions } from '@/lib/config/model-strengths';
import {
  fitChampionsLeagueClubStrengths,
  type ClubStrengthMatch,
} from '@/lib/model/champions-league/club-strengths';
import {
  calculateExpectedGoals,
  type ExpectedGoals,
} from '@/lib/model/expected-goals';
import {
  calculateLeagueAverages,
  type LeagueAverages,
} from '@/lib/model/league-averages';
import { selectTrainingMatches, type TrainingMatch } from '@/lib/model/matches';
import type { RegularizedVenueStrength } from '@/lib/model/regularized-strengths';
import { db } from '../db/client';
import { competitions, matches, teamCompetitions } from '../db/schema';
// Fitted on the 2025/26 league phase, with the league penalty selected by
// rolling validation on matchdays 4–8. Offsets act on the log goal rate.
const leagueOffsets = new Map([
  ['BL1', 0.02430635179030745],
  ['FL1', 0.05027312432989828],
  ['PD', 0.046019024172004576],
  ['PL', 0.2961251690933485],
  ['SA', 0.060083938133906924],
  ['PPL', 0.045455739944242],
  ['DED', -0.03068034829721848],
]);
const domesticAttackWeight = 0.1617964948523877;
const domesticDefenceWeight = 0.33523759417001786;
const domesticCodes = [...leagueOffsets.keys()];
const neutral = {
  attack: 1,
  defence: 1,
  lowData: true,
  matchCount: 0,
  effectiveMatchCount: 0,
};
const dayMs = 86_400_000;
type DomesticStrength = { code: string; attack: number; defence: number };

function estimateDomesticStrength(
  teamId: number,
  code: string,
  history: readonly TrainingMatch[],
  league: LeagueAverages | null,
  cutoff: Date,
): DomesticStrength | null {
  if (!league || league.homeGoalsPerMatch <= 0 || league.awayGoalsPerMatch <= 0) {
    return null;
  }

  const { halfLifeDays, priorMatchCount } = strengthModelOptions.PL;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let expectedFor = 0;
  let expectedAgainst = 0;
  let totalWeight = 0;
  let squaredWeight = 0;

  for (const match of history) {
    const home = match.homeTeamId === teamId;
    if (!home && match.awayTeamId !== teamId) continue;

    const ageDays = (cutoff.getTime() - match.utcDate.getTime()) / dayMs;
    const weight = 2 ** (-ageDays / halfLifeDays);
    goalsFor += weight * (home ? match.homeGoals90 : match.awayGoals90);
    goalsAgainst += weight * (home ? match.awayGoals90 : match.homeGoals90);
    expectedFor +=
      weight * (home ? league.homeGoalsPerMatch : league.awayGoalsPerMatch);
    expectedAgainst +=
      weight * (home ? league.awayGoalsPerMatch : league.homeGoalsPerMatch);
    totalWeight += weight;
    squaredWeight += weight * weight;
  }

  if (squaredWeight === 0 || expectedFor <= 0 || expectedAgainst <= 0) return null;
  const effective = totalWeight ** 2 / squaredWeight;
  if (effective < 5) return null;

  const weight = effective / (effective + priorMatchCount);
  return {
    code,
    attack: 1 + weight * (goalsFor / expectedFor - 1),
    defence: 1 + weight * (goalsAgainst / expectedAgainst - 1),
  };
}

function adjustGoalRate(
  rate: number,
  offence: DomesticStrength | null,
  defence: DomesticStrength | null,
) {
  const attack = offence ? domesticAttackWeight * Math.log(offence.attack) : 0;
  const conceded = defence ? domesticDefenceWeight * Math.log(defence.defence) : 0;
  const homeLeague = offence ? (leagueOffsets.get(offence.code) ?? 0) : 0;
  const awayLeague = defence ? (leagueOffsets.get(defence.code) ?? 0) : 0;
  const adjustment = attack + conceded + homeLeague - awayLeague;
  return rate * Math.exp(Math.max(-1, Math.min(1, adjustment)));
}

export async function loadChampionsLeagueDomesticInputs(
  season: number,
  teamIds: readonly number[],
  cutoff: Date,
) {
  if (teamIds.length === 0) return null;
  try {
    const [memberships, matchesByLeague, europeanRows] = await db.batch([
      db
        .select({ code: competitions.code, teamId: teamCompetitions.teamId })
        .from(teamCompetitions)
        .innerJoin(competitions, eq(teamCompetitions.competitionId, competitions.id))
        .where(
          and(
            inArray(competitions.code, domesticCodes),
            eq(teamCompetitions.season, season),
            inArray(teamCompetitions.teamId, teamIds),
          ),
        ),
      db
        .select({ code: competitions.code, match: matches })
        .from(matches)
        .innerJoin(competitions, eq(matches.competitionId, competitions.id))
        .where(
          and(
            inArray(competitions.code, domesticCodes),
            inArray(matches.season, [season - 1, season]),
            eq(matches.stage, 'REGULAR_SEASON'),
            eq(matches.status, 'FINISHED'),
            lt(matches.utcDate, cutoff),
          ),
        ),
      db
        .select({ match: matches })
        .from(matches)
        .innerJoin(competitions, eq(matches.competitionId, competitions.id))
        .where(
          and(
            eq(competitions.code, 'CL'),
            inArray(matches.season, [season - 1, season]),
            inArray(matches.stage, [
              'LEAGUE_STAGE',
              'PLAYOFFS',
              'LAST_16',
              'QUARTER_FINALS',
              'SEMI_FINALS',
            ]),
            eq(matches.status, 'FINISHED'),
            lt(matches.utcDate, cutoff),
          ),
        ),
    ]);

    const domesticByTeam = new Map<number, DomesticStrength>();
    const training: ClubStrengthMatch[] = [];
    for (const code of domesticCodes) {
      const history = selectTrainingMatches(
        matchesByLeague.filter((row) => row.code === code).map((row) => row.match),
        cutoff,
      );
      for (const match of history) {
        training.push({ ...match, competitionCode: code });
      }
      const league = calculateLeagueAverages(
        history,
        cutoff,
        strengthModelOptions.PL.halfLifeDays,
      );
      for (const { teamId } of memberships.filter(
        (member) => member.code === code,
      )) {
        if (
          memberships.some(
            (member) => member.teamId === teamId && member.code !== code,
          )
        ) {
          // Two league memberships do not identify a unique domestic strength.
          continue;
        }
        const strength = estimateDomesticStrength(
          teamId,
          code,
          history,
          league,
          cutoff,
        );
        if (strength) domesticByTeam.set(teamId, strength);
      }
    }

    const europeanMatches = europeanRows.map(({ match }) => match);
    const priorSeason = selectTrainingMatches(
      europeanMatches.filter(
        (match) => match.season === season - 1 && match.stage === 'LEAGUE_STAGE',
      ),
      cutoff,
    );
    // The club model was checked with a previous season of Champions League results.
    const clubRates =
      domesticByTeam.size >= 2 && priorSeason.length > 0
        ? fitChampionsLeagueClubStrengths(
            [
              ...training,
              ...selectTrainingMatches(europeanMatches, cutoff).map((match) => ({
                ...match,
                competitionCode: 'CL',
              })),
            ],
            cutoff,
          )
        : null;

    return { byTeam: domesticByTeam, clubRates };
  } catch {
    throw new Error('Champions League domestic strengths could not be loaded');
  }
}

export function calculateChampionsLeagueGoals({
  league,
  home,
  away,
  nationalHome = null,
  nationalAway = null,
}: {
  league: LeagueAverages | null;
  home: RegularizedVenueStrength | null;
  away: RegularizedVenueStrength | null;
  nationalHome?: DomesticStrength | null;
  nationalAway?: DomesticStrength | null;
}): { baseline: ExpectedGoals | null; adjusted: ExpectedGoals | null } {
  const homeVenue = home ?? neutral;
  const awayVenue = away ?? neutral;
  const goals = calculateExpectedGoals(league, homeVenue, awayVenue);
  const homeEligible = homeVenue.matchCount >= 2;
  const awayEligible = awayVenue.matchCount >= 2;
  const baseline = homeEligible && awayEligible ? goals : null;
  const adjusted =
    goals &&
    (nationalHome || nationalAway) &&
    (homeEligible || nationalHome) &&
    (awayEligible || nationalAway)
      ? {
          home: adjustGoalRate(goals.home, nationalHome, nationalAway),
          away: adjustGoalRate(goals.away, nationalAway, nationalHome),
          lowData: goals.lowData,
        }
      : null;
  return { baseline, adjusted };
}
