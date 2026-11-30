import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useRooms } from './RoomContext.jsx';
import { useAudit } from './AuditContext.jsx';
import { buildAcademicSeed } from '../data/academicSeed.js';
import * as ops from '../utils/academicOps.js';

// Academic scheduling state (frontend simulation, localStorage). Kept separate from regular bookings.
// Shape (easy to map to MongoDB collections later):
//   semesters[]   { id, name, academicYear, startDate, endDate, status, holidays[{date,name}] }
//   schedules[]   recurring weekly class definitions (days[], times, room, teacher, batch, section, status, history[])
//   occurrences[] one class on one date, id = OCC-<scheduleId>-<yyyymmdd> (so generation never duplicates)
const KEY = 'campusspace.academic.v1';
const AcademicContext = createContext(null);

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* storage unavailable */
  }
  if (raw) {
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const res = ops.sanitizeStore(parsed);
    if (res.ok) return res.store;
    try {
      localStorage.setItem(`${KEY}.corrupt`, raw); // keep the unreadable data instead of destroying it
    } catch {
      /* ignore */
    }
  }
  return buildAcademicSeed();
}

export function AcademicProvider({ children }) {
  const { user, directory } = useAuth();
  const { rooms } = useRooms();
  const { log } = useAudit();
  const [now, setNow] = useState(() => new Date());
  const [store, setStore] = useState(() => {
    const t = new Date();
    return ops.reconcileOccurrences(ops.sweepCompleted(load(), t), t);
  });

  const storeRef = useRef(store);
  storeRef.current = store;
  const userRef = useRef(user);
  userRef.current = user;
  const usersRef = useRef(directory);
  usersRef.current = directory;
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;
  const bookingsRef = useRef([]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* ignore */
    }
  }, [store]);

  // Another tab changed the timetable: adopt it (validated) so availability never uses stale classes.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== KEY || !e.newValue) return;
      try {
        const res = ops.sanitizeStore(JSON.parse(e.newValue));
        if (res.ok) {
          storeRef.current = res.store;
          setStore(res.store);
        }
      } catch {
        /* ignore corrupted data */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Persist "completed" for classes that have ended.
  useEffect(() => {
    const next = ops.sweepCompleted(storeRef.current, now);
    if (next !== storeRef.current) {
      storeRef.current = next;
      setStore(next);
    }
  }, [now]);

  const makeEnv = () => ({
    now: new Date(),
    actor: userRef.current ? { id: userRef.current.id, name: userRef.current.name, role: userRef.current.role } : null,
    bookings: bookingsRef.current,
    rooms: roomsRef.current,
    users: usersRef.current,
  });

  // Runs an op against the latest store, enforcing permissions inside the op, then persists and audits it.
  const run = useCallback((name, op, args) => {
    const env = makeEnv();
    const res = op(storeRef.current, args, env);
    if (!res.ok) {
      if (res.denied) {
        log({ type: 'security', tag: 'unauthorized', severity: 'warning', actor: userRef.current?.email ?? 'guest', message: `Unauthorized academic action blocked: ${name} (${env.actor?.role ?? 'guest'})` });
      }
      return res;
    }
    storeRef.current = res.store;
    setStore(res.store);
    log({ type: 'academic', severity: res.severity ?? 'info', actor: userRef.current?.email ?? 'system', message: res.message ?? name });
    return res;
  }, [log]);

  const actions = useMemo(() => ({
    createSemester: (a) => run('createSemester', ops.createSemester, a),
    updateSemester: (a) => run('updateSemester', ops.updateSemester, a),
    setSemesterStatus: (a) => run('setSemesterStatus', ops.setSemesterStatus, a),
    createSchedule: (a) => run('createSchedule', ops.createSchedule, a),
    updateSchedule: (a) => run('updateSchedule', ops.updateSchedule, a),
    setScheduleStatus: (a) => run('setScheduleStatus', ops.setScheduleStatus, a),
    cancelSchedule: (a) => run('cancelSchedule', ops.cancelSchedule, a),
    cancelOccurrenceByTeacher: (a) => run('cancelOccurrenceByTeacher', ops.cancelOccurrenceByTeacher, a),
    cancelOccurrenceByAdmin: (a) => run('cancelOccurrenceByAdmin', ops.cancelOccurrenceByAdmin, a),
    changeOccurrenceRoom: (a) => run('changeOccurrenceRoom', ops.changeOccurrenceRoom, a),
    rescheduleOccurrence: (a) => run('rescheduleOccurrence', ops.rescheduleOccurrence, a),
    assignSubstitute: (a) => run('assignSubstitute', ops.assignSubstitute, a),
    // read-only previews for live form feedback
    previewSchedule: (a) => ops.previewSchedule(storeRef.current, a, makeEnv()),
    previewOccurrence: (a) => ops.previewOccurrenceChange(storeRef.current, a, makeEnv()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [run]);

  const setBookingsSnapshot = useCallback((b) => {
    bookingsRef.current = b;
  }, []);
  const resetAcademic = useCallback(() => {
    const s = buildAcademicSeed();
    storeRef.current = s;
    setStore(s);
  }, []);

  // Always the latest store, even from a stale closure (used to revalidate availability right before booking actions).
  const getStore = useCallback(() => storeRef.current, []);

  const value = useMemo(
    () => ({ store, now, semesters: store.semesters, schedules: store.schedules, occurrences: store.occurrences, getStore, actions, setBookingsSnapshot, resetAcademic }),
    [store, now, getStore, actions, setBookingsSnapshot, resetAcademic]
  );
  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>;
}

export function useAcademic() {
  const ctx = useContext(AcademicContext);
  if (!ctx) throw new Error('useAcademic must be used inside <AcademicProvider>');
  return ctx;
}
