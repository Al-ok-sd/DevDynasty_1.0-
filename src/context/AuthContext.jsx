import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAudit } from './AuditContext.jsx';
import { LEGACY_USERS_KEY, ROLE_LABELS, SEED_USERS, SESSION_KEY, SESSION_TTL, USERS_KEY } from '../data/authData.js';

// FRONTEND-ONLY mock auth. Passwords are kept in plain text in localStorage.
// This is a demo and must never be used as real security.

const AuthContext = createContext(null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toPublic = (u) => ({ id: u.id, name: u.name, studentId: u.studentId, email: u.email, role: u.role });

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fall through */
  }
  let legacy = [];
  try {
    legacy = JSON.parse(localStorage.getItem(LEGACY_USERS_KEY) ?? '[]');
  } catch {
    /* ignore */
  }
  const seen = new Set(SEED_USERS.map((u) => u.email.toLowerCase()));
  const migrated = legacy
    .filter((u) => !seen.has(u.email.toLowerCase()))
    .map((u) => ({ status: 'active', joinedAt: new Date().toISOString(), ...u }));
  return [...SEED_USERS, ...migrated];
}

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const { user, expiresAt } = JSON.parse(raw);
    if (!user || Date.now() > expiresAt) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

function writeSession(user, remember) {
  const ttl = remember ? SESSION_TTL.remember : SESSION_TTL.short;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ user, expiresAt: Date.now() + ttl }));
  } catch {
    /* storage unavailable: session lives in memory only */
  }
}

export function AuthProvider({ children }) {
  const { log } = useAudit();
  const [users, setUsers] = useState(loadUsers);
  const [user, setUser] = useState(readSession);
  const usersRef = useRef(users);
  usersRef.current = users;
  const userRef = useRef(user);
  userRef.current = user;

  useEffect(() => {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch {
      /* ignore */
    }
  }, [users]);

  const findByEmail = (email) => usersRef.current.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  const isEmailTaken = useCallback((email) => !!findByEmail(email), []);

  const login = useCallback(
    async ({ email, password, remember = false }) => {
      await sleep(700); // simulate network
      const found = findByEmail(email);
      if (!found || found.password !== password) {
        log({ type: 'auth', tag: 'failed_login', severity: 'warning', actor: email.trim() || 'unknown', message: 'Failed sign-in attempt (wrong password)' });
        return { ok: false, error: 'ACCESS DENIED: invalid email or password.' };
      }
      if (found.status !== 'active') {
        log({ type: 'auth', tag: 'failed_login', severity: 'warning', actor: found.email, message: 'Blocked sign-in: account suspended' });
        return { ok: false, error: 'ACCOUNT SUSPENDED: contact a CampusSpace administrator.' };
      }
      const pub = toPublic(found);
      writeSession(pub, remember);
      setUser(pub);
      log({ type: 'auth', tag: 'login', actor: found.email, message: `Signed in as ${ROLE_LABELS[found.role]}` });
      return { ok: true, user: pub };
    },
    [log]
  );

  const register = useCallback(
    async ({ name, studentId, email, password, role }) => {
      await sleep(600);
      if (findByEmail(email)) return { ok: false, error: 'This email is already registered.' };
      const created = {
        id: `u-${Date.now()}`,
        name: name.trim(),
        studentId: studentId.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        status: 'active',
        joinedAt: new Date().toISOString(),
      };
      setUsers((l) => [...l, created]);
      const pub = toPublic(created);
      writeSession(pub, false);
      setUser(pub);
      log({ type: 'user', actor: created.email, message: `New ${ROLE_LABELS[role]} account registered` });
      return { ok: true, user: pub };
    },
    [log]
  );

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    if (userRef.current) log({ type: 'auth', actor: userRef.current.email, message: 'Signed out' });
    setUser(null);
  }, [log]);

  // Profile: change display name (also updates the stored session).
  const updateProfile = useCallback(({ name }) => {
    const me = userRef.current;
    if (!me) return { ok: false, error: 'Not signed in.' };
    const clean = name.trim();
    setUsers((l) => l.map((u) => (u.id === me.id ? { ...u, name: clean } : u)));
    setUser({ ...me, name: clean });
    try {
      const raw = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
      if (raw) localStorage.setItem(SESSION_KEY, JSON.stringify({ ...raw, user: { ...raw.user, name: clean } }));
    } catch {
      /* ignore */
    }
    log({ type: 'user', actor: me.email, message: 'Updated profile name' });
    return { ok: true };
  }, [log]);

  const changePassword = useCallback(({ current, next }) => {
    const me = userRef.current;
    const entry = me && usersRef.current.find((u) => u.id === me.id);
    if (!entry) return { ok: false, error: 'Not signed in.' };
    if (entry.password !== current) {
      log({ type: 'auth', severity: 'warning', actor: me.email, message: 'Password change rejected: wrong current password' });
      return { ok: false, error: 'Current password is incorrect.' };
    }
    setUsers((l) => l.map((u) => (u.id === me.id ? { ...u, password: next } : u)));
    log({ type: 'auth', actor: me.email, message: 'Password changed' });
    return { ok: true };
  }, [log]);

  // Admin: account status management.
  const setUserStatus = useCallback((id, status) => {
    setUsers((l) => l.map((u) => (u.id === id ? { ...u, status } : u)));
  }, []);
  const resetUsers = useCallback(() => setUsers(SEED_USERS), []);

  // If the signed-in account is suspended, end the session.
  useEffect(() => {
    if (!user) return;
    const entry = users.find((u) => u.id === user.id);
    if (entry && entry.status !== 'active') logout();
  }, [users, user, logout]);

  const directory = useMemo(() => users.map(({ password, ...rest }) => rest), [users]);

  const value = useMemo(
    () => ({ user, isAuthenticated: !!user, login, register, logout, isEmailTaken, directory, setUserStatus, resetUsers, updateProfile, changePassword }),
    [user, login, register, logout, isEmailTaken, directory, setUserStatus, resetUsers, updateProfile, changePassword]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
