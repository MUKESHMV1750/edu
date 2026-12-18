let appInstance = null;
let syncHelpers = null;
let initPromise = null;
let lastPullAt = 0;
const PULL_TTL_MS = 3000;

function loadBackendModules() {
  if (!appInstance) {
    const serverMod = require('../server');
    appInstance = serverMod.app;
  }
  if (!syncHelpers) {
    syncHelpers = require('../config/supabaseSync');
  }
  return { app: appInstance, ...syncHelpers };
}

async function ensureServerlessReady(req, helpers) {
  const { initSupabaseSync, pullFromSupabaseToSqlite, flushPendingSync } = helpers;

  if (!initPromise) {
    initPromise = initSupabaseSync().catch((err) => {
      initPromise = null;
      throw err;
    });
    await initPromise;
    lastPullAt = Date.now();
    return;
  }

  await initPromise;

  if (req.method === 'GET' && Date.now() - lastPullAt > PULL_TTL_MS) {
    lastPullAt = Date.now();
    await flushPendingSync().catch(() => {});
    await pullFromSupabaseToSqlite().catch(() => {});
  }
}

async function flushWithTimeout(flushPendingSync, timeoutMs = 2500) {
  await Promise.race([
    flushPendingSync(),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

module.exports = async (req, res) => {
  let modules;
  try {
    modules = loadBackendModules();
  } catch (err) {
    console.error('[Vercel Cold-Start Module Error]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(
      JSON.stringify({
        error: 'Backend module startup failed',
        details: err.message,
        code: err.code || null,
        nodeVersion: process.version,
      })
    );
  }

  try {
    await ensureServerlessReady(req, modules);
  } catch (err) {
    console.error('[Vercel Serverless Init Error]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(
      JSON.stringify({
        error: 'Database initialization failed',
        details: err.message,
      })
    );
  }

  const { app, flushPendingSync } = modules;
  const shouldFlush = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';

  if (shouldFlush) {
    const origEnd = res.end.bind(res);
    let flushed = false;
    res.end = (...args) => {
      if (flushed) return origEnd(...args);
      flushed = true;
      flushWithTimeout(flushPendingSync)
        .catch((err) => console.warn('[Supabase Sync] Flush warning:', err.message))
        .finally(() => origEnd(...args));
      return res;
    };
  }

  return new Promise((resolve) => {
    const done = () => resolve();
    res.once('finish', done);
    res.once('close', done);
    app(req, res, (err) => {
      if (err && !res.headersSent) {
        res.statusCode = err.status || 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
      } else if (!res.writableEnded) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Not found' }));
      }
    });
  });
};
