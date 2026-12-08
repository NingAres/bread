import { readFile } from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';
import { pathToFileURL } from 'node:url';

/** Apply the additive schema to an explicitly configured direct connection for the target branch. */
export async function migrate(connection = process.env.DATABASE_URL_DIRECT) {
  if (!connection) throw new Error('DATABASE_URL_DIRECT is required for migrations');
  if (new URL(connection).hostname.includes('-pooler')) throw new Error('Use a direct connection for migration');
  const sql = neon(connection);
  const source = await readFile(new URL('./migrations/001_workspace.sql', import.meta.url), 'utf8');
  const statements = source.split(/^-- statement-break\s*$/m).map(s => s.trim()).filter(Boolean);
  await sql.transaction(statements.map(statement => sql.query(statement)));
  console.log('Workspace schema ready.');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await migrate();
