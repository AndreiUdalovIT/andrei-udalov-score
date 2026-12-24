import 'server-only';

import { asc, eq, inArray } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';

import type {
  AccountFavorites,
  AccountFavoritesMutation,
} from '@/lib/football/account-favorites';

import { favoriteTeams, teams, userPreferences } from '../db/schema';

type MutationResult =
  | { kind: 'ok'; favorites: AccountFavorites; ignoredTeamIds: number[] }
  | {
      kind: 'conflict' | 'invalid-order' | 'team-not-found';
      favorites: AccountFavorites;
    };

export async function getAccountFavorites<
  TResult extends PgQueryResultHKT,
  TSchema extends Record<string, unknown>,
>(
  database: PgDatabase<TResult, TSchema>,
  userId: string,
): Promise<AccountFavorites> {
  // A single statement reads the ordered list and revision from the same
  // database snapshot. An account without its settings row has an empty list.
  const rows = await database
    .select({
      revision: userPreferences.favoritesRevision,
      teamId: favoriteTeams.teamId,
    })
    .from(userPreferences)
    .leftJoin(favoriteTeams, eq(favoriteTeams.userId, userPreferences.userId))
    .where(eq(userPreferences.userId, userId))
    .orderBy(asc(favoriteTeams.position));

  return {
    revision: rows[0]?.revision ?? 0,
    teamIds: rows.flatMap(({ teamId }) => (teamId === null ? [] : [teamId])),
  };
}

function sameOrder(left: readonly number[], right: readonly number[]) {
  return (
    left.length === right.length && left.every((id, index) => id === right[index])
  );
}

export async function mutateAccountFavorites<
  TResult extends PgQueryResultHKT,
  TSchema extends Record<string, unknown>,
>(
  database: PgDatabase<TResult, TSchema>,
  userId: string,
  mutation: AccountFavoritesMutation,
): Promise<MutationResult> {
  return database.transaction(async (tx) => {
    await tx.insert(userPreferences).values({ userId }).onConflictDoNothing();

    // All list writers take the same per-account lock, including the first
    // synchronization. A concurrent writer reads the committed revision.
    await tx
      .select({ userId: userPreferences.userId })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .for('update');

    const current = await getAccountFavorites(tx, userId);
    const currentIds = new Set(current.teamIds);
    let next: number[];
    let ignoredTeamIds: number[] = [];

    switch (mutation.action) {
      case 'merge': {
        const additions = [...new Set(mutation.teamIds)].filter(
          (teamId) => !currentIds.has(teamId),
        );
        const known = additions.length
          ? await tx
              .select({ id: teams.id })
              .from(teams)
              .where(inArray(teams.id, additions))
          : [];
        const knownIds = new Set(known.map(({ id }) => id));
        ignoredTeamIds = additions.filter((id) => !knownIds.has(id));
        next = [...current.teamIds, ...additions.filter((id) => knownIds.has(id))];
        break;
      }
      case 'add': {
        next = [...current.teamIds];
        if (!currentIds.has(mutation.teamId)) {
          const index = Math.min(mutation.position ?? next.length, next.length);
          next.splice(index, 0, mutation.teamId);
        }
        break;
      }
      case 'remove':
        next = current.teamIds.filter((id) => id !== mutation.teamId);
        break;
      case 'reorder':
      case 'replace':
        next = mutation.teamIds;
        break;
    }

    // A replay of an already applied mutation succeeds without a new revision.
    if (sameOrder(current.teamIds, next)) {
      return { kind: 'ok', favorites: current, ignoredTeamIds };
    }

    if (mutation.action !== 'merge' && mutation.revision !== current.revision) {
      return { kind: 'conflict', favorites: current };
    }

    if (
      mutation.action === 'reorder' &&
      (new Set(next).size !== currentIds.size ||
        next.length !== current.teamIds.length ||
        next.some((id) => !currentIds.has(id)))
    ) {
      return { kind: 'invalid-order', favorites: current };
    }

    if (mutation.action === 'add' || mutation.action === 'replace') {
      const additions = next.filter((id) => !currentIds.has(id));
      if (additions.length > 0) {
        const known = await tx
          .select({ id: teams.id })
          .from(teams)
          .where(inArray(teams.id, additions));
        if (known.length !== additions.length) {
          return { kind: 'team-not-found', favorites: current };
        }
      }
    }

    // Replacing inside the transaction avoids transient duplicate positions
    // when swapping clubs under the unique (user_id, position) index.
    await tx.delete(favoriteTeams).where(eq(favoriteTeams.userId, userId));
    for (let offset = 0; offset < next.length; offset += 1000) {
      await tx.insert(favoriteTeams).values(
        next.slice(offset, offset + 1000).map((teamId, index) => ({
          userId,
          teamId,
          position: offset + index,
        })),
      );
    }
    const revision = current.revision + 1;
    await tx
      .update(userPreferences)
      .set({ favoritesRevision: revision })
      .where(eq(userPreferences.userId, userId));

    return {
      kind: 'ok',
      favorites: { teamIds: next, revision },
      ignoredTeamIds,
    };
  });
}
