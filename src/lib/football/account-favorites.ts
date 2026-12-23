import { z } from 'zod';

const teamId = z.number().int().min(1).max(2_147_483_647);
const revision = z.number().int().min(0).max(2_147_483_647);
// Bound a single request below PostgreSQL's parameter limit.
const teamIds = z.array(teamId).max(10_000);

export const accountFavoritesMutationSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('merge'), teamIds }),
  z.strictObject({
    action: z.literal('add'),
    revision,
    teamId,
    position: z.number().int().min(0).max(2_147_483_647).optional(),
  }),
  z.strictObject({ action: z.literal('remove'), revision, teamId }),
  z.strictObject({
    action: z.literal('reorder'),
    revision,
    teamIds: teamIds.refine((ids) => new Set(ids).size === ids.length),
  }),
]);

export type AccountFavoritesMutation = z.infer<
  typeof accountFavoritesMutationSchema
>;

export type AccountFavorites = {
  teamIds: number[];
  revision: number;
};
