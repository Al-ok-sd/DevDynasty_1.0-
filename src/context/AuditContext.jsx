import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildSecuritySeed } from '../data/securitySeed.js';

// Mock security/audit log kept in localStorage.
// Entry: { id, time, type, tag?, severity, actor, ip?, message }
// tag: 'login' | 'failed_login' | 'qr' | 'suspicious_booking' | 'unauthorized'
const KEY = 'campusspace.audit.v2';
const AuditContext = createContext(null);

function mockIp(actor = '') {
  let h = 2166136261;
  for (let i = 0; i < actor.length; i++) {
    h ^= actor.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h >>>= 0;
  return `10.20.${h % 40}.${10 + ((h >> 8) % 200)}`;
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fall through */
  }
  return buildSecuritySeed();
}

export function AuditProvider({ children }) {
  const [logs, setLogs] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(logs));
    } catch {
      /* ignore */
    }
  }, [logs]);

  // entry: { type, message, actor, severity?, tag?, ip? }
  const log = useCallback((entry) => {
    const item = {
      id: `LG-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      time: new Date().toISOString(),
      severity: 'info',
      ip: mockIp(entry.actor),
      ...entry,
    };
    setLogs((l) => [item, ...l].slice(0, 400));
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);
  const resetLogs = useCallback(() => setLogs(buildSecuritySeed()), []);

  const value = useMemo(() => ({ logs, log, clearLogs, resetLogs }), [logs, log, clearLogs, resetLogs]);
  return <AuditContext.Provider value={value}>{children}</AuditContext.Provider>;
}

export function useAudit() {
  const ctx = useContext(AuditContext);
  if (!ctx) throw new Error('useAudit must be used inside <AuditProvider>');
  return ctx;
}
