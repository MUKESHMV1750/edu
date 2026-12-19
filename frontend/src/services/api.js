import axios from 'axios';

export function normalizeApiBase(rawUrl) {
  const cleaned = String(rawUrl || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api(?:\/health)?$/i, '');

  if (!cleaned) return '';

  try {
    const parsed = new URL(cleaned);
    // Prevent accidentally routing API traffic to Vercel dashboard URLs
    if (parsed.hostname === 'vercel.com' || parsed.hostname.endsWith('.vercel.com')) {
      console.warn('[API Config] Ignoring invalid Vercel dashboard URL in VITE_API_URL:', cleaned);
      return '';
    }
    return parsed.origin;
  } catch {
    return cleaned;
  }
}

const API_BASE = normalizeApiBase(import.meta.env.VITE_API_URL);

const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sedms_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('sedms_token');
      localStorage.removeItem('sedms_user');
      localStorage.removeItem('sedms_session_expires_at');
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export function getFileUrl(filePath) {
  if (!filePath) return '';
  if (filePath.startsWith('http://') || filePath.startsWith('https://')) return filePath;
  return `${API_BASE}${filePath}`;
}

export default api;
