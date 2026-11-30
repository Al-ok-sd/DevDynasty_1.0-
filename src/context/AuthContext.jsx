import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth.js';
import * as adminApi from '../api/admin.js';
import { ApiError, setSessionExpiredHandler } from '../api/client.js';
import { mapUser } from '../api/mappers.js';
import { useApp } from './AppContext.jsx';

const AuthContext = createContext(null);

const toFailure = (error) => ({
  ok: false,
  error: error instanceof ApiError ? error.message : 'The request could not be completed.',
  code: error?.code,
  fieldErrors: error?.fieldErrors ?? {},
});

export function AuthProvider({ children }) {
  const { addToast } = useApp();
  const [user, setUser] = useState(null);
  const [directory, setDirectory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setSessionExpiredHandler(() => {
      if (active) setUser(null);
    });

    authApi.getCurrentUser()
      .then((currentUser) => {
        if (active) setUser(mapUser(currentUser));
      })
      .catch((error) => {
        if (!active) return;
        if (error.status !== 401 || error.code !== 'AUTH_REQUIRED') {
          addToast({ title: 'API connection failed', message: error.message, tone: 'danger', duration: 8000 });
        }
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      setSessionExpiredHandler(() => {});
    };
  }, [addToast]);

  useEffect(() => {
    let active = true;
    if (user?.role !== 'admin') {
      setDirectory([]);
      return () => { active = false; };
    }

    authApi.listUsers()
      .then(async ({ users, pagination }) => {
        const allUsers = [...users];
        for (let page = 2; page <= pagination.totalPages; page += 1) {
          const result = await authApi.listUsers({ page });
          allUsers.push(...result.users);
        }
        if (active) setDirectory(allUsers.map(mapUser));
      })
      .catch((error) => {
        if (active) {
          addToast({ title: 'Could not load user directory', message: error.message, tone: 'danger' });
        }
      });

    return () => { active = false; };
  }, [user, addToast]);

  const login = useCallback(async ({ email, password }) => {
    try {
      const result = mapUser(await authApi.login({ email, password }));
      setUser(result);
      return { ok: true, user: result };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const register = useCallback(async (form) => {
    try {
      const response = await authApi.register(form);
      return {
        ok: true,
        emailSent: response.data.emailSent,
        emailVerificationRequired: response.data.emailVerificationRequired,
      };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const verifyEmail = useCallback(async ({ email, otp }) => {
    try {
      await authApi.verifyEmail({ email, otp });
      return { ok: true };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const resendOtp = useCallback(async (email) => {
    try {
      await authApi.resendOtp(email);
      return { ok: true };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    try {
      await authApi.forgotPassword(email);
      return { ok: true };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const resetPassword = useCallback(async ({ token, password }) => {
    try {
      await authApi.resetPassword({ token, password });
      return { ok: true };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
      setUser(null);
      return { ok: true };
    } catch (error) {
      setUser(null);
      return toFailure(error);
    }
  }, []);

  const updateProfile = useCallback(async ({ name }) => {
    try {
      const updated = mapUser(await authApi.updateProfile(name));
      setUser(updated);
      setDirectory((users) => users.map((entry) => entry.id === updated.id ? updated : entry));
      return { ok: true };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const changePassword = useCallback(async ({ current, next }) => {
    try {
      await authApi.changePassword({ current, next });
      setUser(null);
      return { ok: true };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const setUserStatus = useCallback(async (id, status) => {
    try {
      const response = await authApi.setUserStatus(id, status);
      const updated = mapUser(response.user);
      setDirectory((users) => users.map((entry) => entry.id === updated.id ? updated : entry));
      return { ok: true, user: updated, upcomingBookings: response.upcomingBookings ?? 0, message: response.message };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const setUserRole = useCallback(async (id, role, reason) => {
    try {
      const updated = mapUser(await adminApi.updateUserRole(id, role, reason));
      setDirectory((users) => users.map((entry) => entry.id === updated.id ? updated : entry));
      return { ok: true, user: updated, message: `Role changed to ${updated.role}.` };
    } catch (error) {
      return toFailure(error);
    }
  }, []);

  const value = useMemo(() => ({
    user,
    directory,
    loading,
    isAuthenticated: Boolean(user),
    login,
    register,
    verifyEmail,
    resendOtp,
    requestPasswordReset,
    resetPassword,
    logout,
    updateProfile,
    changePassword,
    setUserStatus,
    setUserRole,
  }), [
    user, directory, loading, login, register, verifyEmail, resendOtp, requestPasswordReset, resetPassword,
    logout, updateProfile, changePassword, setUserStatus, setUserRole,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
