import { api } from './client.js';

export const getCurrentUser = async () => (await api('/auth/me')).data.user;

export const login = async ({ email, password }) =>
  (await api('/auth/login', { method: 'POST', body: { email, password } })).data.user;

export const register = async ({ name, studentId, email, password }) =>
  api('/auth/register', {
    method: 'POST',
    body: { fullName: name, studentId, email, password },
  });

export const verifyEmail = async ({ email, otp }) =>
  api('/auth/verify-email', { method: 'POST', body: { email, otp } });

export const resendOtp = async (email) =>
  api('/auth/resend-otp', { method: 'POST', body: { email } });

export const forgotPassword = async (email) =>
  api('/auth/forgot-password', { method: 'POST', body: { email } });

export const resetPassword = async ({ token, password }) =>
  api('/auth/reset-password', { method: 'POST', body: { token, password } });

export const logout = async () => api('/auth/logout', { method: 'POST' });

export const updateProfile = async (name) =>
  (await api('/auth/profile', { method: 'PATCH', body: { fullName: name } })).data.user;

export const changePassword = async ({ current, next }) =>
  api('/auth/change-password', {
    method: 'PATCH',
    body: { currentPassword: current, password: next },
  });

export const listUsers = async (query = {}) =>
  (await api('/admin/users', { query: { page: 1, limit: 100, ...query } })).data;

export const setUserStatus = async (id, status) => {
  const response = await api(`/admin/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { isActive: status === 'active' },
  });
  return { ...response.data, message: response.message };
};
