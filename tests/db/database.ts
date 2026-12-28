import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);

/**
 * The parts of Supabase the migrations rely on. The default privileges matter:
 * Supabase grants new tables and functions to the API roles, and the migrations
 * have to revoke what should not be public.
 */
const SUPABASE_BASE = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role BYPASSRLS;

  CREATE SCHEMA auth;
  CREATE TABLE auth.users (
    id uuid PRIMARY KEY,
    email text,
    raw_app_meta_data jsonb NOT NULL DEFAULT '{}',
    updated_at timestamptz
  );
  CREATE TABLE auth.identities (
    user_id uuid,
    provider text,
    identity_data jsonb,
    updated_at timestamptz
  );
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;

  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean);
  CREATE TABLE storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text,
    name text
  );
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

  GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated, service_role;
  GRANT ALL ON storage.objects TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
`;

export const ALICE = '00000000-0000-4000-8000-00000000000a';
export const BOB = '00000000-0000-4000-8000-00000000000b';
export const ADMIN = '00000000-0000-4000-8000-0000000000ad';
export const ART = '00000000-0000-4000-8000-000000000001';
export const OTHER_ART = '00000000-0000-4000-8000-000000000002';

const FIXTURES = `
  INSERT INTO auth.users (id, email) VALUES
    ('${ALICE}', 'alice@ferretgallery.local'),
    ('${BOB}', 'bob@ferretgallery.local'),
    ('${ADMIN}', 'boss@ferretgallery.local');
  UPDATE public.profiles SET role = 'admin' WHERE id = '${ADMIN}';
  INSERT INTO public.illustrations (id, title, storage_path) VALUES
    ('${ART}', 'First', 'uploads/1.png'),
    ('${OTHER_ART}', 'Second', 'uploads/2.png');
`;

type Role = 'anon' | 'authenticated';
type Row = Record<string, unknown>;

export class TestDatabase {
  private constructor(private readonly db: PGlite) {}

  /** Replays every migration in order on an empty database. */
  static async create(): Promise<TestDatabase> {
    const db = new PGlite();
    await db.exec(SUPABASE_BASE);
    const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      try {
        await db.exec(await readFile(new URL(file, MIGRATIONS), 'utf8'));
      } catch (cause) {
        throw new Error(`Migration ${file} failed: ${(cause as Error).message}`, { cause });
      }
    }
    await db.exec(FIXTURES);
    return new TestDatabase(db);
  }

  /** Each test runs in a transaction that is rolled back afterwards. */
  begin = () => this.db.exec('BEGIN');
  rollback = () => this.db.exec('ROLLBACK');
  close = () => this.db.close();

  /** Runs as the owner, bypassing row-level security. */
  async asOwner(sql: string, params: unknown[] = []): Promise<Row[]> {
    await this.db.exec('RESET ROLE');
    return (await this.db.query<Row>(sql, params)).rows;
  }

  asAnon = (sql: string, params: unknown[] = []) => this.run('anon', '', sql, params);

  as = (userId: string, sql: string, params: unknown[] = []) =>
    this.run('authenticated', userId, sql, params);

  // The savepoint keeps the test's transaction usable after a rejected query.
  private async run(role: Role, userId: string, sql: string, params: unknown[]): Promise<Row[]> {
    await this.db.query(`SELECT set_config('test.uid', $1, true)`, [userId]);
    await this.db.exec(`SAVEPOINT attempt; SET LOCAL ROLE ${role}`);
    try {
      const { rows } = await this.db.query<Row>(sql, params);
      await this.db.exec('RESET ROLE; RELEASE SAVEPOINT attempt');
      return rows;
    } catch (err) {
      await this.db.exec('ROLLBACK TO SAVEPOINT attempt; RELEASE SAVEPOINT attempt');
      throw err;
    }
  }
}

/** Missing privilege, or a row rejected by a policy's WITH CHECK. */
export const DENIED = { code: '42501' };
export const RATE_LIMITED = { code: 'PT429' };
