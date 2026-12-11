import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Pool as NeonPool } from '@neondatabase/serverless';
import pg from 'pg';
import { readFinancialState, writeFinancialChanges } from './financial-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Configure DATABASE_URL com a conexão PostgreSQL.');
const Pool = process.env.DATABASE_DRIVER === 'tcp' ? pg.Pool : NeonPool;
export const db = new Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 15000 });
db.on('error', error => console.error('Conexão PostgreSQL interrompida.', error.code || error.name));
const schemaVersion = 'relational-finances-v1';
const lockFinances = client => client.query('SELECT pg_advisory_xact_lock(91240621)');

export async function transaction(work) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function initializeFinancialSchema() {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await transaction(async client => {
    await lockFinances(client);
    await client.query(schema);
    await client.query('INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING', [schemaVersion]);
  });
}

export async function assertFinancialSchema() {
  const result = await db.query('SELECT 1 FROM schema_migrations WHERE name = $1', [schemaVersion]).catch(error => {
    if (error.code === '42P01') return null;
    throw error;
  });
  if (!result?.rowCount) throw new Error('Inicialize o banco com RUN_MIGRATIONS=1.');
}

export const loadState = () => readFinancialState(db);

export function updateState(work) {
  return transaction(async client => {
    await lockFinances(client);
    const before = await readFinancialState(client);
    const state = structuredClone(before);
    const result = await work(state, client);
    await writeFinancialChanges(client, before, state);
    return result;
  });
}

export async function withLease(key, seconds, work) {
  const owner = randomUUID();
  const { rowCount } = await db.query(`INSERT INTO job_leases (name, owner, until) VALUES ($1, $2, now() + $3 * interval '1 second')
    ON CONFLICT (name) DO UPDATE SET owner = EXCLUDED.owner, until = EXCLUDED.until WHERE job_leases.until <= now() RETURNING owner`, [key, owner, seconds]);
  if (!rowCount) return { busy: true };
  try { return { value: await work() }; }
  finally { await db.query('DELETE FROM job_leases WHERE name = $1 AND owner = $2', [key, owner]).catch(() => {}); }
}
