import api from './api';

export async function loginUser({ identifier, password, role }) {
  const { data } = await api.post('/auth/login', { identifier, password, role });
  if (!data || typeof data !== 'object' || !data.token || !data.user) {
    throw new Error(
      'Unable to reach the SEDMS backend API. Set VITE_API_URL to your deployed backend URL (or start the local backend on port 5000).'
    );
  }
  return data;
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me');
  return data;
}

export async function changeUserPassword({ currentPassword, newPassword }) {
  const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
  return data;
}
