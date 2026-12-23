import 'server-only';

import { Pool } from '@neondatabase/serverless';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';

import { authSchema } from '../db/auth-schema';
import { createAuth, readAuthConfig } from './config';

export async function withAuth<T>(
  action: (
    auth: ReturnType<typeof createAuth>,
    database: NeonDatabase<typeof authSchema>,
  ) => Promise<T>,
): Promise<T> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');

  const config = readAuthConfig(process.env);

  // Registration requires interactive transactions across several tables.
  const pool = new Pool({ connectionString: url });
  try {
    const database = drizzle(pool, { schema: authSchema, casing: 'snake_case' });
    return await action(createAuth(database, config), database);
  } finally {
    await pool.end();
  }
}
