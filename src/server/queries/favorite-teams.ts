import 'server-only';

import { getCompetitionSeasonConfig } from '@/lib/config/competition-seasons';
import { siteCompetitionCodes } from '@/lib/config/competitions';
import type { FavoriteTeamCardData } from '@/lib/football/favorite-team-card';

import { getTeamForm, getTeamMatchFeed } from './matches';
import { getTeam, getTeamCurrentCompetitions } from './teams';

/** Compose a favorite club card from the same cached data as the team page. */
export async function getFavoriteTeamCard(
  teamId: number,
): Promise<FavoriteTeamCardData | null> {
  const team = await getTeam(teamId);
  if (!team) return null;

  const [competitions, history] = await Promise.all([
    getTeamCurrentCompetitions(teamId),
    getTeamForm(teamId),
  ]);
  const seasons = siteCompetitionCodes.flatMap((code) => {
    const row = competitions.find((competition) => competition.code === code);
    return row ? [{ code, season: row.season }] : [];
  });
  const primary = seasons[0];
  const mainStage =
    primary && getCompetitionSeasonConfig(primary.code, primary.season)?.mainStage;
  const standing =
    primary &&
    competitions.find(
      (row) =>
        row.code === primary.code &&
        row.season === primary.season &&
        row.position !== null &&
        row.points !== null &&
        (!mainStage || row.stage === mainStage || row.stage === null),
    );

  const recent = history.all.slice(0, 5);
  const last = recent[0];
  const atHome = last?.venue === 'home';
  const [next] = await getTeamMatchFeed(teamId, seasons, { upcomingLimit: 1 });

  return {
    team: {
      id: team.id,
      name: team.shortName || team.name,
      fullName: team.name,
      crest: team.crest,
      tla: team.tla,
    },
    league: primary
      ? {
          code: primary.code,
          ...(standing && standing.position !== null && standing.points !== null
            ? { standing: { position: standing.position, points: standing.points } }
            : {}),
        }
      : undefined,
    form: [...recent].reverse().map(({ result }) => result),
    lastMatch: last
      ? {
          id: last.id,
          homeTeam: atHome ? team.shortName || team.name : last.opponent.name,
          awayTeam: atHome ? last.opponent.name : team.shortName || team.name,
          score: {
            home: atHome ? last.goalsFor : last.goalsAgainst,
            away: atHome ? last.goalsAgainst : last.goalsFor,
          },
          result: last.result,
        }
      : null,
    nextMatch: next
      ? {
          id: next.id,
          homeTeam: next.homeTeam
            ? next.homeTeam.shortName || next.homeTeam.name
            : null,
          awayTeam: next.awayTeam
            ? next.awayTeam.shortName || next.awayTeam.name
            : null,
          kickoff: next.utcDate.toISOString(),
          ...(next.prediction
            ? {
                prediction: {
                  percentages: next.prediction.percentages,
                  favorite: next.prediction.favorite,
                },
              }
            : {}),
        }
      : null,
  };
}
