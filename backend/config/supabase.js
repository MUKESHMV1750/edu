const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const SUPABASE_STORAGE_BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'sedms-files';

const isSupabaseConfigured = Boolean(SUPABASE_URL && (SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY));

let supabase = null;
if (isSupabaseConfigured) {
  supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY,
    { auth: { persistSession: false } }
  );
}

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.zip': 'application/zip',
};

let bucketVerified = false;

async function ensureStorageBucket() {
  if (!supabase || bucketVerified) return false;
  try {
    const { data: buckets, error } = await supabase.storage.listBuckets();
    if (error) return false;
    const exists = (buckets || []).some((b) => b.name === SUPABASE_STORAGE_BUCKET);
    if (!exists) {
      await supabase.storage.createBucket(SUPABASE_STORAGE_BUCKET, { public: true });
    }
    bucketVerified = true;
    return true;
  } catch {
    return false;
  }
}

/**
 * Uploads a local file to Supabase Storage if configured, otherwise returns local relative path.
 */
async function storeUploadedFile(localFilePath, destFolder, originalName) {
  const safeName = `${Date.now()}-${originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  if (supabase && process.env.DB_MODE === 'supabase') {
    try {
      await ensureStorageBucket();
      const fileBuffer = fs.readFileSync(localFilePath);
      const storagePath = `${destFolder}/${safeName}`;
      const ext = path.extname(originalName).toLowerCase();
      const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';

      const { error } = await supabase.storage
        .from(SUPABASE_STORAGE_BUCKET)
        .upload(storagePath, fileBuffer, { upsert: true, contentType });

      if (!error) {
        const { data } = supabase.storage
          .from(SUPABASE_STORAGE_BUCKET)
          .getPublicUrl(storagePath);
        if (process.env.VERCEL || process.env.VERCEL_ENV) {
          try {
            if (fs.existsSync(localFilePath)) fs.unlinkSync(localFilePath);
          } catch {
            // ignore /tmp cleanup error
          }
        }
        return {
          storage: 'supabase',
          path: data.publicUrl,
          fileName: originalName,
        };
      }
      console.warn('Supabase storage upload failed, falling back to local:', error.message);
    } catch (err) {
      console.warn('Supabase storage upload fallback to local:', err.message);
    }
  }

  const relativePath = `/uploads/${destFolder}/${path.basename(localFilePath)}`;
  return {
    storage: 'local',
    path: relativePath,
    fileName: originalName,
  };
}

async function checkSupabaseConnection() {
  if (!supabase) {
    return { configured: false, connected: false, bucketReady: false, error: 'Supabase credentials missing' };
  }
  try {
    const [{ error: dbErr }, { data: buckets, error: stErr }] = await Promise.all([
      supabase.from('users').select('id', { count: 'exact', head: true }),
      supabase.storage.listBuckets(),
    ]);
    const bucketReady = !stErr && (buckets || []).some((b) => b.name === SUPABASE_STORAGE_BUCKET);
    return {
      configured: true,
      connected: !dbErr,
      bucketReady,
      error: dbErr?.message || stErr?.message || null,
    };
  } catch (err) {
    return { configured: true, connected: false, bucketReady: false, error: err.message };
  }
}

module.exports = {
  supabase,
  isSupabaseConfigured,
  SUPABASE_STORAGE_BUCKET,
  ensureStorageBucket,
  storeUploadedFile,
  checkSupabaseConnection,
};
