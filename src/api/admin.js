import { api } from './client.js';

export const getDashboard = async (query = {}) => (await api('/admin/dashboard', { query })).data;
export const getRoomAnalytics = async (query = {}) => (await api('/admin/analytics/rooms', { query })).data;
export const getSecurityLogs = async (query = {}) => (await api('/admin/security-logs', { query })).data;
export const getCheckIns = async (query = {}) => (await api('/qr/check-ins', { query })).data;

export const updateUserRole = async (id, role, reason) =>
  (await api(`/admin/users/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    body: {
      role: role === 'moderator' ? 'club_moderator' : role,
      ...(reason && { reason }),
    },
  })).data.user;

export const getAffectedBookings = async (id, query = {}) =>
  (await api(`/admin/rooms/${encodeURIComponent(id)}/affected-bookings`, { query })).data;

export const updateMaintenance = async (id, body) => {
  const response = await api(`/admin/rooms/${encodeURIComponent(id)}/maintenance`, { method: 'PATCH', body });
  return { ...response.data, message: response.message };
};

export const getRoomQr = async (id) =>
  (await api(`/admin/rooms/${encodeURIComponent(id)}/qr`)).data;

export const generateRoomQr = async (id, regenerate = false) =>
  api(`/admin/rooms/${encodeURIComponent(id)}/${regenerate ? 'regenerate' : 'generate'}-qr`, {
    method: 'POST',
  });

export const setRoomQrStatus = async (id, active) =>
  api(`/admin/rooms/${encodeURIComponent(id)}/qr/status`, {
    method: 'PATCH',
    body: { active },
  });
