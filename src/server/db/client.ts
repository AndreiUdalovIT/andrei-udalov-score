// Fails the build if a Client Component imports the database: the connection
// string must never reach the browser.
import 'server-only';

import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';

import * as schema from './schema';

function createDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set: add the Neon dev branch to .env.local',
    );
  }
  return drizzle({ client: neon(url), schema, casing: 'snake_case' });
}

let database: ReturnType<typeof createDatabase> | undefined;

/**
 * HTTP database client without a persistent database connection.
 * db.batch() runs statements in a non-interactive transaction.
 * Interactive transactions require a WebSocket client.
 */
export const db = new Proxy({} as ReturnType<typeof createDatabase>, {
  get(_target, property) {
    const client = (database ??= createDatabase());
    const member = Reflect.get(client, property);
    return typeof member === 'function' ? member.bind(client) : member;
  },
});
