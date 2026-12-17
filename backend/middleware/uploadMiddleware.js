const multer = require('multer');
const os = require('os');
const path = require('path');
const fs = require('fs');

const isServerless = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const uploadsRoot = isServerless ? path.join(os.tmpdir(), 'uploads') : path.join(__dirname, '..', 'uploads');
const folders = ['assignments', 'submissions', 'materials', 'presentations', 'excel', 'timetable', 'portal-logos', 'general'];
folders.forEach((folder) => {
  const dir = path.join(uploadsRoot, folder);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

const ALLOWED_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.zip',
  '.xls', '.xlsx', '.csv', '.png', '.jpg', '.jpeg', '.txt',
]);

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);
const PORTAL_LOGO_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg']);

function createUploader(subFolder = 'general', maxFileSizeMb = 25, allowedExts = ALLOWED_EXTENSIONS) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      const target = path.join(uploadsRoot, subFolder);
      if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
      cb(null, target);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      cb(null, `${Date.now()}-${base}${ext}`);
    },
  });

  const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExts.has(ext)) {
      return cb(new Error(`File type ${ext} is not allowed.`));
    }
    cb(null, true);
  };

  return multer({
    storage,
    fileFilter,
    limits: { fileSize: maxFileSizeMb * 1024 * 1024 },
  });
}

function createImageUploader(subFolder = 'timetable', maxFileSizeMb = 10) {
  return createUploader(subFolder, maxFileSizeMb, IMAGE_EXTENSIONS);
}

function createPortalLogoUploader(subFolder = 'portal-logos', maxFileSizeMb = 5) {
  return createUploader(subFolder, maxFileSizeMb, PORTAL_LOGO_EXTENSIONS);
}

module.exports = {
  createUploader,
  createImageUploader,
  createPortalLogoUploader,
  uploadsRoot,
};
