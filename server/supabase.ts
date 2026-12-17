import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { DatabaseSync } from 'node:sqlite';

export const TABLE_PK_MAP: Record<string, string> = {
  users: 'id',
  passkeys: 'id',
  webauthn_challenges: 'id',
  user_sessions: 'token',
  recovery_codes: 'id',
  face_templates: 'id',
  assignments: 'id',
  assignment_allocations: 'id',
  assignment_execution_counters: 'id',
  student_performance_evaluations: 'id',
  student_record_marks: 'id',
  submissions: 'id',
  code_executions: 'id',
  quizzes: 'id',
  quiz_questions: 'id',
  quiz_allocations: 'id',
  quiz_attempts: 'id',
  quiz_student_questions: 'id',
  activity_sessions: 'id',
  activity_events: 'id',
  paste_events: 'id',
  system_config: 'key',
  lab_absence_requests: 'id',
  notifications: 'id',
  lab_attendance: 'id',
  lab_lock_schedules: 'id',
  absence_makeup_allocations: 'id',
};

export const ALL_TABLES = Object.keys(TABLE_PK_MAP);

function resolveSupabaseUrl(): string {
  const explicitUrl = (process.env.SUPABASE_URL || '').trim();
  if (explicitUrl) {
    return explicitUrl.replace(/\/+$/, '');
  }
  const projectId = (process.env.SUPABASE_PROJECT_ID || '').trim();
  if (projectId) {
    return `https://${projectId}.supabase.co`;
  }
  return '';
}

function resolveSupabaseKey(): { key: string; isSecret: boolean } {
  const secretKey = (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (secretKey) {
    return { key: secretKey, isSecret: true };
  }
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { key: publishableKey, isSecret: false };
}

const supabaseUrl = resolveSupabaseUrl();
const { key: supabaseKey, isSecret: hasSecretKey } = resolveSupabaseKey();

let supabaseClient: SupabaseClient | null = null;
if (supabaseUrl && supabaseKey) {
  supabaseClient = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function getSupabaseClient(): SupabaseClient | null {
  return supabaseClient;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseClient);
}

export function isSupabaseSecretConfigured(): boolean {
  return Boolean(supabaseClient && hasSecretKey);
}

export function formatSupabaseError(err: any): { status: number; message: string; code?: string } {
  const code = String(err?.code || '');
  const rawMsg = String(err?.message || err || 'Supabase database error');

  if (code === 'PGRST205' || rawMsg.includes('schema cache')) {
    return {
      status: 503,
      code,
      message:
        'Supabase tables are not initialized yet. Run supabase/migrations/20261216_smartlab_schema.sql in your Supabase SQL Editor.',
    };
  }
  if (code === '42501' || rawMsg.toLowerCase().includes('row-level security') || rawMsg.toLowerCase().includes('permission denied')) {
    return {
      status: 503,
      code,
      message:
        'Supabase Row Level Security blocked write access. Add SUPABASE_SECRET_KEY in Settings -> Secrets so the server can write securely.',
    };
  }
  if (code === '23505' || rawMsg.toLowerCase().includes('duplicate key')) {
    return {
      status: 409,
      code,
      message: 'Account already registered. Please sign in.',
    };
  }
  return {
    status: 500,
    code,
    message: rawMsg,
  };
}

function getSqliteTableColumns(rawDb: DatabaseSync, table: string): Set<string> {
  const cols = rawDb.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
  return new Set(cols.map((c) => c.name));
}

export function upsertRowsIntoSqlite(rawDb: DatabaseSync, table: string, rows: Record<string, any>[]) {
  if (!rows.length || !TABLE_PK_MAP[table]) return;
  const validCols = getSqliteTableColumns(rawDb, table);
  const cols = Object.keys(rows[0]).filter((c) => validCols.has(c));
  if (!cols.length) return;

  const colList = cols.map((c) => `"${c}"`).join(', ');
  const placeholders = cols.map(() => '?').join(', ');
  const stmt = rawDb.prepare(`INSERT OR REPLACE INTO "${table}" (${colList}) VALUES (${placeholders})`);

  rawDb.exec('BEGIN IMMEDIATE');
  try {
    for (const row of rows) {
      const vals = cols.map((c) => {
        const v = row[c];
        return v === undefined ? null : v;
      });
      stmt.run(...vals);
    }
    rawDb.exec('COMMIT');
  } catch (err) {
    try {
      rawDb.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

async function fetchAllRowsFromSupabaseTable(client: SupabaseClient, table: string): Promise<{ rows: Record<string, any>[]; error?: any }> {
  const pageSize = 1000;
  let offset = 0;
  const allRows: Record<string, any>[] = [];

  while (true) {
    const { data, error } = await client
      .from(table)
      .select('*')
      .range(offset, offset + pageSize - 1);

    if (error) {
      return { rows: allRows, error };
    }
    if (!data || data.length === 0) {
      break;
    }
    allRows.push(...data);
    if (data.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return { rows: allRows };
}

export async function hydrateFromSupabase(rawDb: DatabaseSync): Promise<{ hydrated: boolean; reason?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { hydrated: false, reason: 'not_configured' };
  }

  try {
    let usersCountInSupabase = 0;
    let schemaMissing = false;

    for (const table of ALL_TABLES) {
      const { rows, error } = await fetchAllRowsFromSupabaseTable(client, table);
      if (error) {
        if (error.code === 'PGRST205') {
          schemaMissing = true;
          break;
        }
        if (error.code === '42501') {
          console.warn(`[Supabase] RLS blocked reading table "${table}". Add SUPABASE_SECRET_KEY in Settings -> Secrets.`);
          continue;
        }
        console.warn(`[Supabase] Hydrate warning for "${table}":`, error.message);
        continue;
      }

      if (table === 'users') {
        usersCountInSupabase = rows.length;
      }

      if (rows.length > 0) {
        upsertRowsIntoSqlite(rawDb, table, rows);
      }
    }

    if (schemaMissing) {
      console.warn('[Supabase] Schema tables not found in Supabase yet. Run supabase/migrations/20261216_smartlab_schema.sql in Supabase SQL Editor.');
      return { hydrated: false, reason: 'schema_missing' };
    }

    // If Supabase users table is empty, push seeded initial faculty & system_config rows to Supabase
    if (usersCountInSupabase === 0) {
      const seedUsers = rawDb.prepare('SELECT * FROM users').all() as Record<string, any>[];
      if (seedUsers.length > 0) {
        await upsertRowsInSupabase('users', seedUsers);
      }
      const seedConfig = rawDb.prepare('SELECT * FROM system_config').all() as Record<string, any>[];
      if (seedConfig.length > 0) {
        await upsertRowsInSupabase('system_config', seedConfig);
      }
    }

    return { hydrated: true };
  } catch (err: any) {
    console.warn('[Supabase] Hydration failed:', err?.message || err);
    return { hydrated: false, reason: err?.message || 'unknown_error' };
  }
}

export async function upsertRowsInSupabase(
  table: string,
  rows: Record<string, any>[]
): Promise<{ ok: boolean; error?: string; code?: string; status?: number }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, status: 503, error: 'Supabase is not configured. Add SUPABASE_URL and SUPABASE_SECRET_KEY in Settings -> Secrets.' };
  }
  if (!rows.length) return { ok: true };

  const pkCol = TABLE_PK_MAP[table] || 'id';
  const chunkSize = 500;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await client.from(table).upsert(chunk, { onConflict: pkCol });
    if (error) {
      const formatted = formatSupabaseError(error);
      return { ok: false, error: formatted.message, code: formatted.code, status: formatted.status };
    }
  }
  return { ok: true };
}

export async function deleteKeysInSupabase(
  table: string,
  keys: Array<string | number>
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client || !keys.length) return { ok: true };

  const pkCol = TABLE_PK_MAP[table] || 'id';
  const chunkSize = 200;
  for (let i = 0; i < keys.length; i += chunkSize) {
    const chunk = keys.slice(i, i + chunkSize);
    const { error } = await client.from(table).delete().in(pkCol, chunk);
    if (error) {
      return { ok: false, error: formatSupabaseError(error).message };
    }
  }
  return { ok: true };
}

export async function findStudentConflictInSupabase(
  usn: string,
  email: string
): Promise<{ exists: boolean; row?: Record<string, any>; error?: { status: number; message: string; code?: string } }> {
  const client = getSupabaseClient();
  if (!client) return { exists: false };

  const { data: byUsn, error: err1 } = await client
    .from('users')
    .select('*')
    .ilike('usn', usn)
    .limit(1);

  if (err1) {
    return { exists: false, error: formatSupabaseError(err1) };
  }
  if (byUsn && byUsn.length > 0) {
    return { exists: true, row: byUsn[0] };
  }

  const { data: byEmail, error: err2 } = await client
    .from('users')
    .select('*')
    .ilike('email', email)
    .limit(1);

  if (err2) {
    return { exists: false, error: formatSupabaseError(err2) };
  }
  if (byEmail && byEmail.length > 0) {
    return { exists: true, row: byEmail[0] };
  }

  return { exists: false };
}

export async function findFacultyConflictInSupabase(
  facultyId: string,
  email: string
): Promise<{ exists: boolean; row?: Record<string, any>; error?: { status: number; message: string; code?: string } }> {
  const client = getSupabaseClient();
  if (!client) return { exists: false };

  const { data: byId, error: err1 } = await client
    .from('users')
    .select('*')
    .ilike('faculty_id', facultyId)
    .limit(1);

  if (err1) {
    return { exists: false, error: formatSupabaseError(err1) };
  }
  if (byId && byId.length > 0) {
    return { exists: true, row: byId[0] };
  }

  const { data: byEmail, error: err2 } = await client
    .from('users')
    .select('*')
    .ilike('email', email)
    .limit(1);

  if (err2) {
    return { exists: false, error: formatSupabaseError(err2) };
  }
  if (byEmail && byEmail.length > 0) {
    return { exists: true, row: byEmail[0] };
  }

  return { exists: false };
}

export async function checkUsernameExistsInSupabase(username: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  const { data, error } = await client
    .from('users')
    .select('id')
    .ilike('username', username)
    .limit(1);
  if (error || !data) return false;
  return data.length > 0;
}

export async function fetchStudentByUsnFromSupabase(
  rawDb: DatabaseSync,
  usn: string
): Promise<Record<string, any> | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('users')
    .select('*')
    .ilike('usn', usn.trim())
    .eq('role', 'student')
    .limit(1);

  if (error || !data || data.length === 0) return null;
  upsertRowsIntoSqlite(rawDb, 'users', [data[0]]);
  return data[0];
}

export async function fetchFacultyByIdentifierFromSupabase(
  rawDb: DatabaseSync,
  identifier: string
): Promise<Record<string, any> | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const clean = identifier.trim();
  const { data: byFacId } = await client
    .from('users')
    .select('*')
    .ilike('faculty_id', clean)
    .in('role', ['faculty', 'admin'])
    .limit(1);

  if (byFacId && byFacId.length > 0) {
    upsertRowsIntoSqlite(rawDb, 'users', [byFacId[0]]);
    return byFacId[0];
  }

  const { data: byEmail } = await client
    .from('users')
    .select('*')
    .ilike('email', clean)
    .in('role', ['faculty', 'admin'])
    .limit(1);

  if (byEmail && byEmail.length > 0) {
    upsertRowsIntoSqlite(rawDb, 'users', [byEmail[0]]);
    return byEmail[0];
  }

  return null;
}

export async function fetchUserByIdFromSupabase(
  rawDb: DatabaseSync,
  userId: string
): Promise<Record<string, any> | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('users')
    .select('*')
    .eq('id', userId)
    .limit(1);

  if (error || !data || data.length === 0) return null;
  upsertRowsIntoSqlite(rawDb, 'users', [data[0]]);
  return data[0];
}

export async function fetchSessionFromSupabase(
  rawDb: DatabaseSync,
  token: string
): Promise<Record<string, any> | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('user_sessions')
    .select('*')
    .eq('token', token)
    .eq('is_valid', 1)
    .limit(1);

  if (error || !data || data.length === 0) return null;
  upsertRowsIntoSqlite(rawDb, 'user_sessions', [data[0]]);
  await fetchUserByIdFromSupabase(rawDb, data[0].user_id);
  return data[0];
}

// Background serialized sync queue for all SQLite table mutations
const dirtyTables = new Set<string>();
const pendingDeletes = new Map<string, Set<string | number>>();
let syncTimer: NodeJS.Timeout | null = null;
let syncChain: Promise<void> = Promise.resolve();

export function scheduleTableSync(
  rawDb: DatabaseSync,
  table: string,
  deletedKeys?: Array<string | number>
) {
  if (!getSupabaseClient() || !TABLE_PK_MAP[table]) return;

  dirtyTables.add(table);
  if (deletedKeys && deletedKeys.length > 0) {
    let set = pendingDeletes.get(table);
    if (!set) {
      set = new Set();
      pendingDeletes.set(table, set);
    }
    for (const k of deletedKeys) set.add(k);
  }

  if (syncTimer) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const tablesToSync = Array.from(dirtyTables);
    dirtyTables.clear();
    const deletesSnapshot = new Map<string, Array<string | number>>();
    for (const [t, set] of pendingDeletes.entries()) {
      deletesSnapshot.set(t, Array.from(set));
    }
    pendingDeletes.clear();

    syncChain = syncChain
      .then(async () => {
        for (const t of tablesToSync) {
          const delKeys = deletesSnapshot.get(t) || [];
          if (delKeys.length > 0) {
            await deleteKeysInSupabase(t, delKeys);
          }
          const rows = rawDb.prepare(`SELECT * FROM "${t}"`).all() as Record<string, any>[];
          if (rows.length > 0) {
            await upsertRowsInSupabase(t, rows);
          }
        }
      })
      .catch((err) => {
        console.warn('[Supabase] Background sync warning:', err?.message || err);
      });
  }, 80);
}
