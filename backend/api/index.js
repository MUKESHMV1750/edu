const express = require('express');
const { app } = require('../server');
const {
  initSupabaseSync,
  pullFromSupabaseToSqlite,
  flushPendingSync,
} = require('../config/supabaseSync');

let initPromise = null;
let lastPullAt = 0;
const PULL_TTL_MS = 3000;

async function ensureServerlessReady(req) {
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

const serverlessApp = express();

serverlessApp.use(async (req, res, next) => {
  try {
    await ensureServerlessReady(req);
  } catch (err) {
    console.error('[Vercel Serverless Init Error]', err);
    return res.status(500).json({ error: 'Database initialization failed' });
  }

  let flushed = false;
  const shouldFlush = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';

  if (shouldFlush) {
    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (!flushed) {
        flushed = true;
        return flushPendingSync()
          .catch((err) => console.warn('[Supabase Sync] Flush warning:', err.message))
          .finally(() => origJson(body));
      }
      return origJson(body);
    };

    const origSend = res.send.bind(res);
    res.send = (body) => {
      if (!flushed) {
        flushed = true;
        return flushPendingSync()
          .catch((err) => console.warn('[Supabase Sync] Flush warning:', err.message))
          .finally(() => origSend(body));
      }
      return origSend(body);
    };
  }

  return next();
});

serverlessApp.use(app);

module.exports = serverlessApp;
