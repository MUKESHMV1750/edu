const { db } = require('./db');
const { supabase, ensureStorageBucket } = require('./supabase');

// Dependency-ordered table sync list
const SYNC_TABLES = [
  { name: 'users', conflict: 'id', boolCols: ['is_active', 'must_change_password'] },
  { name: 'departments', conflict: 'id', boolCols: [] },
  { name: 'semesters', conflict: 'id', boolCols: ['is_active'] },
  { name: 'staff', conflict: 'id', boolCols: [] },
  { name: 'subjects', conflict: 'id', boolCols: [] },
  { name: 'students', conflict: 'id', boolCols: ['face_registered'] },
  { name: 'classrooms', conflict: 'id', boolCols: ['is_available'] },
  { name: 'timetable', conflict: 'id', boolCols: ['is_published'] },
  { name: 'timetable_images', conflict: 'id', boolCols: [] },
  { name: 'attendance_sessions', conflict: 'id', boolCols: ['require_qr'] },
  {
    name: 'attendance_records',
    conflict: 'id',
    boolCols: ['location_verified', 'pin_verified', 'face_verified', 'face_fallback_manual', 'qr_verified'],
  },
  { name: 'assignments', conflict: 'id', boolCols: [] },
  { name: 'assignment_submissions', conflict: 'id', boolCols: [] },
  { name: 'classroom_bookings', conflict: 'id', boolCols: [] },
  { name: 'live_classes', conflict: 'id', boolCols: [], jsonCols: ['slides_json'] },
  { name: 'live_class_participants', conflict: 'id', boolCols: ['is_minimized', 'is_online', 'rejoin_locked'] },
  { name: 'live_class_activities', conflict: 'id', boolCols: [] },
  { name: 'internal_marks', conflict: 'id', boolCols: ['is_published'] },
  { name: 'study_materials', conflict: 'id', boolCols: [], notNullCols: ['file_name', 'file_path'] },
  { name: 'notifications', conflict: 'id', boolCols: [] },
  { name: 'notification_reads', conflict: 'notification_id,user_id', boolCols: [] },
  { name: 'notification_dismissals', conflict: 'notification_id,user_id', boolCols: [] },
  { name: 'students_portal_cards', conflict: 'id', boolCols: [] },
  { name: 'academic_reports', conflict: 'id', boolCols: [], jsonCols: ['summary_json'] },
  { name: 'audit_logs', conflict: 'id', boolCols: [] },
  { name: 'feedback_requests', conflict: 'id', boolCols: [] },
  { name: 'department_events', conflict: 'id', boolCols: [] },
  { name: 'system_settings', conflict: 'key', boolCols: [] },
];

const TABLE_MAP = Object.fromEntries(SYNC_TABLES.map((t) => [t.name, t]));
const missingTables = new Set();
const unsupportedColumnsByTable = new Map();

function normalizeRowForPostgres(row, meta) {
  const out = {};
  const skipped = unsupportedColumnsByTable.get(meta.name);
  const boolSet = new Set(meta.boolCols || []);
  const jsonSet = new Set(meta.jsonCols || []);
  const notNullSet = new Set(meta.notNullCols || []);

  for (const [k, v] of Object.entries(row)) {
    if (skipped?.has(k)) continue;
    if (boolSet.has(k)) {
      out[k] = Boolean(v);
    } else if (jsonSet.has(k)) {
      if (typeof v === 'string') {
        try {
          out[k] = JSON.parse(v);
        } catch {
          out[k] = null;
        }
      } else {
        out[k] = v ?? null;
      }
    } else if (notNullSet.has(k)) {
      out[k] = v == null ? '' : String(v);
    } else {
      out[k] = v === '' ? null : v;
    }
  }
  return out;
}

function extractMissingColumn(errMessage = '') {
  const m = errMessage.match(/Could not find the '([^']+)' column/i);
  return m ? m[1] : null;
}

async function syncSingleTable(tableName, options = {}) {
  const { reconcileDeletes = true, incremental = false } = options;
  if (!supabase || process.env.DB_MODE !== 'supabase') return { synced: 0 };
  if (missingTables.has(tableName)) return { skipped: true };

  const meta = TABLE_MAP[tableName];
  if (!meta) return { skipped: true };

  let rows = [];
  try {
    rows = incremental && tableName === 'audit_logs'
      ? db.prepare('SELECT * FROM audit_logs ORDER BY datetime(created_at) DESC LIMIT 20').all()
      : db.prepare(`SELECT * FROM ${tableName}`).all();
  } catch {
    return { skipped: true };
  }

  // Upsert local rows if any
  if (rows.length > 0) {
    let payload = rows.map((r) => normalizeRowForPostgres(r, meta));
    for (let attempt = 0; attempt < 5; attempt++) {
      const { error } = await supabase.from(tableName).upsert(payload, { onConflict: meta.conflict });
      if (!error) break;

      if (error.code === 'PGRST205' || /Could not find the table/i.test(error.message || '')) {
        missingTables.add(tableName);
        return { missingTable: true, error: error.message };
      }

      const missingCol = extractMissingColumn(error.message);
      if (missingCol) {
        if (!unsupportedColumnsByTable.has(tableName)) {
          unsupportedColumnsByTable.set(tableName, new Set());
        }
        unsupportedColumnsByTable.get(tableName).add(missingCol);
        payload = rows.map((r) => normalizeRowForPostgres(r, meta));
        continue;
      }

      if (tableName === 'live_class_participants' && /live_class_participants_exit_status_check/i.test(error.message || '')) {
        payload = payload.map((item) => ({
          ...item,
          exit_status: ['none', 'pending', 'approved', 'rejected'].includes(item.exit_status) ? item.exit_status : 'none',
        }));
        continue;
      }

      console.error(`[Supabase Sync Error] ${tableName}:`, error.message);
      return { error: error.message };
    }
  }

  // Reconcile deletions only when a DELETE ran (or during full sync), never on append-only audit_logs
  if (reconcileDeletes && !meta.conflict.includes(',') && tableName !== 'audit_logs') {
    const pk = meta.conflict;
    const localKeys = new Set(rows.map((r) => String(r[pk])));
    const { data: remoteRows } = await supabase.from(tableName).select(pk);
    if (Array.isArray(remoteRows)) {
      const toDelete = remoteRows.map((r) => String(r[pk])).filter((k) => !localKeys.has(k));
      if (toDelete.length > 0) {
        await supabase.from(tableName).delete().in(pk, toDelete);
      }
    }
  }

  return { synced: rows.length };
}

const pendingTables = new Set();
const pendingDeletes = new Set();
let flushTimer = null;
let flushing = false;
let activeFlushPromise = null;

async function flushQueuedTables() {
  if (activeFlushPromise) return activeFlushPromise;
  if (flushing || pendingTables.size === 0) return;
  flushing = true;
  activeFlushPromise = (async () => {
    try {
      while (pendingTables.size > 0) {
        const snapshot = [...pendingTables];
        const deleteSnapshot = new Set(pendingDeletes);
        pendingTables.clear();
        pendingDeletes.clear();
        // Preserve dependency order
        for (const meta of SYNC_TABLES) {
          if (snapshot.includes(meta.name)) {
            await syncSingleTable(meta.name, {
              reconcileDeletes: deleteSnapshot.has(meta.name),
              incremental: true,
            });
          }
        }
      }
    } finally {
      flushing = false;
      activeFlushPromise = null;
    }
  })();
  return activeFlushPromise;
}

function scheduleFlush() {
  if (flushTimer) return;
  const delayMs = process.env.VERCEL || process.env.VERCEL_ENV ? 0 : 150;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushQueuedTables().catch(() => {});
  }, delayMs);
}

async function flushPendingSync() {
  if (!supabase || process.env.DB_MODE !== 'supabase') return;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  await flushQueuedTables();
}

function detectMutatedTables(sql) {
  const cleaned = String(sql || '').trim();
  const matches = new Set();
  const deletedMatches = new Set();
  const upsertPatterns = [
    /\bINSERT\s+(?:OR\s+\w+\s+)?INTO\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi,
    /\bUPDATE\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+SET\b/gi,
  ];
  for (const re of upsertPatterns) {
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const tbl = m[1];
      if (TABLE_MAP[tbl]) matches.add(tbl);
    }
  }
  const deleteRe = /\bDELETE\s+FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi;
  let dm;
  while ((dm = deleteRe.exec(cleaned)) !== null) {
    const tbl = dm[1];
    if (TABLE_MAP[tbl]) {
      matches.add(tbl);
      deletedMatches.add(tbl);
    }
  }
  return { tables: [...matches], deletedTables: [...deletedMatches] };
}

let hookInstalled = false;

function installMutationSyncHook() {
  if (hookInstalled || !supabase || process.env.DB_MODE !== 'supabase') return;
  hookInstalled = true;

  const originalPrepare = db.prepare.bind(db);
  db.prepare = function patchedPrepare(sql) {
    const stmt = originalPrepare(sql);
    const { tables: mutatedTables, deletedTables } = detectMutatedTables(sql);
    if (mutatedTables.length > 0 && typeof stmt.run === 'function') {
      const originalRun = stmt.run.bind(stmt);
      stmt.run = function patchedRun(...args) {
        const result = originalRun(...args);
        mutatedTables.forEach((t) => pendingTables.add(t));
        deletedTables.forEach((t) => pendingDeletes.add(t));
        scheduleFlush();
        return result;
      };
    }
    return stmt;
  };
}

function normalizeValueForSqlite(val, colName, meta) {
  if (val === undefined || val === null) return null;
  const boolSet = new Set(meta.boolCols || []);
  const jsonSet = new Set(meta.jsonCols || []);
  if (boolSet.has(colName)) {
    return val ? 1 : 0;
  }
  if (jsonSet.has(colName)) {
    return typeof val === 'string' ? val : JSON.stringify(val);
  }
  if (typeof val === 'boolean') {
    return val ? 1 : 0;
  }
  if (typeof val === 'object') {
    return JSON.stringify(val);
  }
  return val;
}

let activePullPromise = null;

async function pullFromSupabaseToSqlite(options = {}) {
  const { signal } = options;
  if (!supabase || process.env.DB_MODE !== 'supabase') {
    return { pulled: false, tables: 0 };
  }

  if (activePullPromise) {
    return activePullPromise;
  }

  activePullPromise = (async () => {
    const fetched = await Promise.all(
      SYNC_TABLES.map(async (meta) => {
        try {
          const { data, error } = await supabase.from(meta.name).select('*');
          if (error) {
            if (error.code === 'PGRST205' || /Could not find the table/i.test(error.message || '')) {
              missingTables.add(meta.name);
            }
            return { meta, rows: null, error };
          }
          return { meta, rows: Array.isArray(data) ? data : [], error: null };
        } catch (err) {
          return { meta, rows: null, error: err };
        }
      })
    );

    if (signal?.aborted) return { pulled: false, tables: 0, aborted: true };

    // Check if remote Supabase already has user records; if empty or errored, preserve local seed to upload
    const usersFetch = fetched.find((item) => item.meta.name === 'users');
    if (!usersFetch || usersFetch.error || !Array.isArray(usersFetch.rows) || usersFetch.rows.length === 0) {
      return { pulled: false, tables: 0 };
    }

    let hydratedTables = 0;
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      for (const { meta, rows } of fetched) {
        if (!rows) continue;
        let sqliteCols = [];
        try {
          sqliteCols = db.prepare(`PRAGMA table_info(${meta.name})`).all().map((c) => c.name);
        } catch {
          continue;
        }
        if (sqliteCols.length === 0) continue;

        db.prepare(`DELETE FROM ${meta.name}`).run();
        if (rows.length > 0) {
          const activeCols = sqliteCols.filter((c) =>
            rows.some((r) => Object.prototype.hasOwnProperty.call(r, c) && r[c] !== undefined)
          );
          if (activeCols.length > 0) {
            const placeholders = activeCols.map(() => '?').join(', ');
            const insertStmt = db.prepare(
              `INSERT OR REPLACE INTO ${meta.name} (${activeCols.join(', ')}) VALUES (${placeholders})`
            );
            for (const row of rows) {
              const values = activeCols.map((c) => normalizeValueForSqlite(row[c], c, meta));
              insertStmt.run(...values);
            }
          }
        }
        hydratedTables++;
      }
      db.exec('COMMIT;');
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }

    return { pulled: true, tables: hydratedTables };
  })().finally(() => {
    activePullPromise = null;
  });

  return activePullPromise;
}

async function syncAllToSupabase() {
  if (!supabase || process.env.DB_MODE !== 'supabase') {
    return { enabled: false, syncedTables: 0, missingTables: [] };
  }

  await ensureStorageBucket();
  let syncedTables = 0;
  const errors = [];

  for (const meta of SYNC_TABLES) {
    const res = await syncSingleTable(meta.name);
    if (res.missingTable) continue;
    if (res.error) errors.push({ table: meta.name, error: res.error });
    else syncedTables++;
  }

  return {
    enabled: true,
    syncedTables,
    totalTables: SYNC_TABLES.length,
    missingTables: [...missingTables],
    errors,
  };
}

async function initSupabaseSync() {
  const { seedDatabase } = require('./db');

  if (!supabase || process.env.DB_MODE !== 'supabase') {
    seedDatabase();
    return { enabled: false };
  }

  const isServerless = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
  if (isServerless) {
    const controller = new AbortController();
    const pullPromise = pullFromSupabaseToSqlite({ signal: controller.signal }).catch(() => ({
      pulled: false,
      tables: 0,
    }));
    const timeoutPromise = new Promise((resolve) =>
      setTimeout(() => {
        controller.abort();
        resolve({ pulled: false, timedOut: true });
      }, 12000)
    );
    const pullRes = await Promise.race([pullPromise, timeoutPromise]);
    installMutationSyncHook();
    if (pullRes.pulled) {
      console.log(`[Supabase Sync] Hydrated ${pullRes.tables}/${SYNC_TABLES.length} tables from Supabase into /tmp SQLite`);
      return { enabled: true, hydratedTables: pullRes.tables, mode: 'pull' };
    }
    seedDatabase();
    return { enabled: true, hydratedTables: 0, mode: pullRes.timedOut ? 'seed-timeout-fallback' : 'seed' };
  }

  installMutationSyncHook();
  const report = await syncAllToSupabase();
  if (report.missingTables.length > 0) {
    console.warn(
      `[Supabase Sync] Synced ${report.syncedTables}/${report.totalTables} tables. Missing tables in Supabase (run updated database/schema.sql): ${report.missingTables.join(', ')}`
    );
  } else {
    console.log(`[Supabase Sync] Connected & synced ${report.syncedTables}/${report.totalTables} tables to ${process.env.SUPABASE_URL}`);
  }
  return report;
}

async function upsertRowsNow(tableName, rows) {
  if (!supabase || process.env.DB_MODE !== 'supabase' || !Array.isArray(rows) || rows.length === 0) {
    return { skipped: true };
  }
  const meta = TABLE_MAP[tableName];
  if (!meta) return { skipped: true };

  let payload = rows.map((r) => normalizeRowForPostgres(r, meta));
  for (let attempt = 0; attempt < 4; attempt++) {
    const { error } = await supabase.from(tableName).upsert(payload, { onConflict: meta.conflict });
    if (!error) {
      pendingTables.delete(tableName);
      return { ok: true, count: rows.length };
    }
    const missingCol = extractMissingColumn(error.message);
    if (missingCol) {
      if (!unsupportedColumnsByTable.has(tableName)) {
        unsupportedColumnsByTable.set(tableName, new Set());
      }
      unsupportedColumnsByTable.get(tableName).add(missingCol);
      payload = rows.map((r) => normalizeRowForPostgres(r, meta));
      continue;
    }
    console.error(`[Supabase Direct Upsert Error] ${tableName}:`, error.message);
    return { error: error.message };
  }
  return { error: 'Failed to upsert row to Supabase' };
}

async function deleteRowNow(tableName, column, value) {
  if (!supabase || process.env.DB_MODE !== 'supabase') return { skipped: true };
  const { error } = await supabase.from(tableName).delete().eq(column, value);
  if (error) {
    console.error(`[Supabase Direct Delete Error] ${tableName}:`, error.message);
    return { error: error.message };
  }
  pendingTables.delete(tableName);
  pendingDeletes.delete(tableName);
  return { ok: true };
}

function hydrateRowsIntoSqlite(tableName, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const meta = TABLE_MAP[tableName];
  if (!meta) return 0;
  const sqliteCols = db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
  const activeCols = sqliteCols.filter((c) =>
    rows.some((r) => Object.prototype.hasOwnProperty.call(r, c) && r[c] !== undefined)
  );
  if (activeCols.length === 0) return 0;

  const placeholders = activeCols.map(() => '?').join(', ');
  const insertStmt = db.prepare(
    `INSERT OR REPLACE INTO ${tableName} (${activeCols.join(', ')}) VALUES (${placeholders})`
  );
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const row of rows) {
      insertStmt.run(...activeCols.map((c) => normalizeValueForSqlite(row[c], c, meta)));
    }
    db.exec('COMMIT;');
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
  return rows.length;
}

async function pullAttendanceSessionFromSupabase({ id, pinCode, qrToken, semester, section } = {}) {
  if (!supabase || process.env.DB_MODE !== 'supabase') return null;

  let query = supabase.from('attendance_sessions').select('*');
  if (id) {
    query = query.eq('id', id);
  } else if (pinCode) {
    query = query.eq('pin_code', String(pinCode).trim()).eq('status', 'active');
    if (semester) query = query.eq('semester', Number(semester));
    if (section) query = query.ilike('section', String(section).trim());
    query = query.order('started_at', { ascending: false }).limit(1);
  } else if (qrToken) {
    query = query.ilike('qr_token', String(qrToken).trim()).eq('status', 'active');
    if (semester) query = query.eq('semester', Number(semester));
    if (section) query = query.ilike('section', String(section).trim());
    query = query.order('started_at', { ascending: false }).limit(1);
  } else {
    return null;
  }

  const { data: sessions, error } = await query;
  if (error || !Array.isArray(sessions) || sessions.length === 0) {
    return null;
  }

  hydrateRowsIntoSqlite('attendance_sessions', sessions);

  const sessionIds = sessions.map((s) => s.id).filter(Boolean);
  if (sessionIds.length > 0) {
    const { data: records } = await supabase
      .from('attendance_records')
      .select('*')
      .in('session_id', sessionIds);
    if (Array.isArray(records) && records.length > 0) {
      hydrateRowsIntoSqlite('attendance_records', records);
    }
  }

  return sessions[0];
}

module.exports = {
  initSupabaseSync,
  pullFromSupabaseToSqlite,
  flushPendingSync,
  syncAllToSupabase,
  syncSingleTable,
  upsertRowsNow,
  deleteRowNow,
  pullAttendanceSessionFromSupabase,
};
