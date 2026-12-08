import { neon } from '@neondatabase/serverless';

/** All SQL is parameterized and account-scoped. Database credentials remain on the app server. */
export function createDatabase(connection) {
  const sql = neon(connection);
  return {
    async read(owner) {
      const rows = await sql`SELECT revision::int, payload AS workspace FROM bread.workspaces WHERE owner_id = ${owner}`;
      return rows[0] ?? { revision: 0, workspace: null };
    },
    async save(owner, revision, operationId, workspace) {
      const rows = await sql`SELECT bread.save_workspace(${owner}, ${revision}, ${operationId}::uuid, ${JSON.stringify(workspace)}::jsonb) AS result`;
      return rows[0].result;
    },
  };
}
