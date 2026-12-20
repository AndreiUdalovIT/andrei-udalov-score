import 'server-only';

import { FootballDataValidationError } from '@/lib/football-data/api';
import { FootballDataHttpError } from '@/lib/football-data/client';

// Only messages produced by our own code may be included in the sync journal.
const safeMessages = new Set([
  'FOOTBALL_DATA_TOKEN is not set',
  'football-data request failed',
  'football-data returned invalid JSON',
  'football-data returned no competition teams',
  'competition season changed during standings sync',
  'Scorers response contains a duplicate player',
  'competition teams could not be saved',
  'competition matches could not be saved',
  'competition standings could not be saved',
  'competition scorers could not be saved',
  'team squad could not be saved',
  'upcoming fixtures could not be loaded',
  'competition strength data could not be loaded',
  'Champions League domestic strengths could not be loaded',
  'prediction could not be published',
  'invalid prediction input',
  'invalid prediction window',
  'sync run could not be started',
  'sync run status could not be saved',
]);

export function describeSyncError(error: unknown): string | undefined {
  if (error instanceof SyncStageError) return error.message;
  if (error instanceof FootballDataHttpError) {
    return `football-data request failed with HTTP ${error.status}`;
  }
  if (error instanceof FootballDataValidationError) {
    return 'football-data response validation failed';
  }
  if (error instanceof DOMException) {
    if (error.name === 'TimeoutError') return 'football-data request timed out';
    if (error.name === 'AbortError') return 'sync operation aborted';
  }
  if (error instanceof Error && safeMessages.has(error.message)) {
    return error.message;
  }
}

export class SyncStageError extends Error {
  constructor(stage: string, error: unknown) {
    super(`${stage}: ${describeSyncError(error) ?? 'sync operation failed'}`);
    this.name = 'SyncStageError';
  }
}

export async function withSyncStage<T>(
  stage: string,
  signal: AbortSignal | undefined,
  task: () => Promise<T>,
): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (signal?.aborted || error instanceof SyncStageError) throw error;
    throw new SyncStageError(stage, error);
  }
}
