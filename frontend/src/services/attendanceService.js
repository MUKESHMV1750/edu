import api from './api';

export async function getAttendanceSessions(params = {}) {
  const { data } = await api.get('/attendance/sessions', { params });
  return data.sessions;
}

export async function lookupAttendanceSessionByPin(pin) {
  const { data } = await api.get('/attendance/lookup-pin', { params: { pin } });
  return data.session;
}

export async function lookupAttendanceSessionByQr(qr) {
  const { data } = await api.get('/attendance/lookup-pin', { params: { qr } });
  return data.session;
}

export async function createAttendanceSession(payload) {
  const { data } = await api.post('/attendance/sessions', payload);
  return data.session;
}

export async function closeAttendanceSession(id) {
  const { data } = await api.post(`/attendance/sessions/${id}/close`);
  return data;
}

export async function deleteAttendanceSession(id) {
  const { data } = await api.delete(`/attendance/sessions/${id}`);
  return data;
}

export async function markStudentAttendance(payload) {
  const { data } = await api.post('/attendance/mark', payload);
  return data;
}

export async function getMyAttendanceSummary() {
  const { data } = await api.get('/attendance/my');
  return data;
}

export async function getAttendanceDashboard(params = {}) {
  const { data } = await api.get('/attendance/dashboard', { params });
  return data;
}

export async function getSessionRecords(sessionId) {
  const { data } = await api.get(`/attendance/sessions/${sessionId}/records`);
  return data;
}

export async function correctAttendanceRecord(payload) {
  const { data } = await api.post('/attendance/correct', payload);
  return data;
}

export async function getAttendanceCorrections() {
  const { data } = await api.get('/attendance/corrections');
  return data.history;
}
