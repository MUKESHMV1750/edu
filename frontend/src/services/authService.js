import api from './api';

export async function loginUser({ identifier, password, role }) {
  const { data } = await api.post('/auth/login', { identifier, password, role });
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
