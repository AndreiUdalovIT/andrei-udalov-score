import 'server-only';

import { z } from 'zod';

import type { ChampionsLeagueForecastInput } from '@/lib/model/champions-league/forecast';

const side = z.enum(['silver', 'blue']);
const teamId = z.int().positive();
const sourceReference = z.string().trim().min(1);
const seededTie = {
  side,
  seededTeamId: teamId,
  firstLegHomeTeamId: teamId.nullable().optional(),
};
const quarterFinalBand = z.union([z.literal(1), z.literal(3)]);
const roundOf16Band = z.union([
  z.literal(1),
  z.literal(3),
  z.literal(5),
  z.literal(7),
]);

const schema = z
  .strictObject({
    season: z.int().positive(),
    playOff: z
      .strictObject({
        sourceReference,
        ties: z
          .array(z.strictObject({ ...seededTie, unseededTeamId: teamId }))
          .length(8),
      })
      .optional(),
    roundOf16: z
      .strictObject({
        sourceReference,
        ties: z
          .array(z.strictObject({ ...seededTie, winnerTeamId: teamId }))
          .length(8),
      })
      .optional(),
    quarterFinals: z
      .strictObject({
        sourceReference,
        ties: z
          .array(
            z.strictObject({
              side,
              seededPairStart: quarterFinalBand,
              firstLegHomeFrom: roundOf16Band.nullable(),
            }),
          )
          .length(4),
      })
      .optional(),
    semiFinals: z
      .strictObject({
        sourceReference,
        ties: z
          .array(
            z.strictObject({ side, firstLegHomeFrom: quarterFinalBand.nullable() }),
          )
          .length(2),
      })
      .optional(),
  })
  .refine(
    ({ playOff, roundOf16, quarterFinals, semiFinals }) =>
      (roundOf16 === undefined || playOff !== undefined) &&
      ((quarterFinals === undefined && semiFinals === undefined) ||
        roundOf16 !== undefined),
  );

type Result =
  | { status: 'ready'; draws?: ChampionsLeagueForecastInput['officialDraws'] }
  | { status: 'unavailable'; reason: 'official-draw-invalid' };

/** Read the confirmed draw for the requested start year from the sync variable. */
export function parseChampionsLeagueDraws(
  value: string | undefined,
  season: number,
): Result {
  if (!value?.trim()) return { status: 'ready' };

  const invalid = {
    status: 'unavailable',
    reason: 'official-draw-invalid',
  } as const;
  let input: unknown;
  try {
    input = JSON.parse(value);
  } catch {
    return invalid;
  }

  const parsed = schema.safeParse(input);
  if (!parsed.success) return invalid;
  if (parsed.data.season !== season) return { status: 'ready' };

  const { playOff, roundOf16, quarterFinals, semiFinals } = parsed.data;
  return {
    status: 'ready',
    draws: {
      playOff,
      roundOf16,
      quarterFinals: quarterFinals && { ...quarterFinals, season },
      semiFinals: semiFinals && { ...semiFinals, season },
    },
  };
}
