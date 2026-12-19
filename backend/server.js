require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');

// Initialize database schema & seed data on boot
require('./config/db');
const { checkSupabaseConnection, SUPABASE_STORAGE_BUCKET } = require('./config/supabase');
const { initSupabaseSync, pullFromSupabaseToSqlite, flushPendingSync } = require('./config/supabaseSync');
const { uploadsRoot } = require('./middleware/uploadMiddleware');

const authRoutes = require('./routes/authRoutes');
const studentStaffRoutes = require('./routes/studentStaffRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const assignmentRoutes = require('./routes/assignmentRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const timetableRoutes = require('./routes/timetableRoutes');
const liveClassRoutes = require('./routes/liveClassRoutes');
const marksReportRoutes = require('./routes/marksReportRoutes');
const extrasAdminRoutes = require('./routes/extrasAdminRoutes');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const isServerless = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
if (
  !process.env.DB_MODE &&
  isServerless &&
  process.env.SUPABASE_URL &&
  (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)
) {
  process.env.DB_MODE = 'supabase';
}
const server = http.createServer(app);

let io;
if (isServerless) {
  const noopRoom = { emit: () => {} };
  io = {
    to: () => noopRoom,
    emit: () => {},
    on: () => {},
  };
} else {
  const { Server } = require('socket.io');
  const { setupLiveClassSocket } = require('./sockets/liveClassSocket');
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });
  setupLiveClassSocket(io);
}
app.set('io', io);

const DEFAULT_ALLOWED_ORIGINS = [
  'https://edu-8crv.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

const envOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins])];

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const normalizedOrigin = origin.replace(/\/+$/, '');
  return (
    allowedOrigins.includes('*') ||
    allowedOrigins.includes(normalizedOrigin) ||
    normalizedOrigin.endsWith('.vercel.app') ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalizedOrigin)
  );
};

// Always apply CORS headers & respond immediately to preflight OPTIONS before helmet/serverless init
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Accept, Origin');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

app.use(compression({ threshold: 1024 }));
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
    optionsSuccessStatus: 204,
  })
);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

if (isServerless) {
  let serverlessInitPromise = null;
  let refreshPullPromise = null;
  let lastPullAt = 0;
  const PULL_TTL_MS = 8000;

  const ensureReady = async (req) => {
    if (!serverlessInitPromise) {
      serverlessInitPromise = initSupabaseSync().catch((err) => {
        serverlessInitPromise = null;
        throw err;
      });
      await serverlessInitPromise;
      lastPullAt = Date.now();
      return;
    }
    await serverlessInitPromise;
    if (
      req.method === 'GET' &&
      req.path !== '/' &&
      req.path !== '/api/health' &&
      !req.path.startsWith('/uploads/')
    ) {
      if (refreshPullPromise) {
        await refreshPullPromise;
      } else if (Date.now() - lastPullAt > PULL_TTL_MS) {
        refreshPullPromise = (async () => {
          try {
            await flushPendingSync().catch(() => {});
            await pullFromSupabaseToSqlite().catch(() => {});
            lastPullAt = Date.now();
          } finally {
            refreshPullPromise = null;
          }
        })();
        await refreshPullPromise;
      }
    }
  };

  app.use(async (req, res, next) => {
    try {
      await ensureReady(req);
    } catch (err) {
      console.error('[Vercel Serverless Init Error]', err);
      return res.status(500).json({ error: 'Database initialization failed', details: err.message });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      const origEnd = res.end.bind(res);
      let flushed = false;
      res.end = (...args) => {
        if (flushed) return origEnd(...args);
        flushed = true;
        let timer;
        const timeoutPromise = new Promise((resolve) => {
          timer = setTimeout(resolve, 10000);
        });
        Promise.race([flushPendingSync(), timeoutPromise])
          .then(() => {
            lastPullAt = Date.now();
          })
          .catch((err) => console.warn('[Supabase Sync] Flush warning:', err.message))
          .finally(() => {
            if (timer) clearTimeout(timer);
            origEnd(...args);
          });
        return res;
      };
    }

    return next();
  });
}

// Static file downloads for uploaded assignments, materials, presentations
app.use('/uploads', express.static(uploadsRoot, { maxAge: '1d', etag: true }));

// Root & Health endpoints
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Annamalai University CSE - SEDMS Backend API',
    health: '/api/health',
  });
});

app.get('/api/health', async (req, res) => {
  const sb = await checkSupabaseConnection();
  res.json({
    status: 'ok',
    service: 'Annamalai University CSE - SEDMS Backend',
    dbMode: process.env.DB_MODE || 'sqlite',
    storageBucket: SUPABASE_STORAGE_BUCKET,
    supabase: sb,
    timestamp: new Date().toISOString(),
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/people', studentStaffRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/timetable', timetableRoutes);
app.use('/api/live-classes', liveClassRoutes);
app.use('/api/academics', marksReportRoutes);
app.use('/api/department', extrasAdminRoutes);

// Global error handler (including multer file-type/size errors)
app.use((err, req, res, next) => {
  if (err) {
    return res.status(err.status || 400).json({ error: err.message || 'Request failed' });
  }
  next();
});

const PORT = process.env.PORT || 5000;
if (require.main === module) {
  initSupabaseSync().catch((err) => {
    console.warn('[Supabase Sync] Startup sync skipped:', err.message);
  });
  server.listen(PORT, () => {
    console.log(`SEDMS Backend + Socket.IO server running on http://localhost:${PORT}`);
  });
}

app.app = app;
app.server = server;
app.io = io;

module.exports = app;
