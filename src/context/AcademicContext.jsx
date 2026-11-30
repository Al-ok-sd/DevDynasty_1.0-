import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import * as academicApi from '../api/academic.js';
import { ApiError } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { useRooms } from './RoomContext.jsx';
import { useApp } from './AppContext.jsx';
import * as ops from '../utils/academicOps.js';

const EMPTY_STORE = { version: 1, semesters: [], schedules: [], occurrences: [] };
const AcademicContext = createContext(null);

export function AcademicProvider({ children }) {
  const { user, directory } = useAuth();
  const { rooms } = useRooms();
  const { addToast } = useApp();
  const [store, setStore] = useState(EMPTY_STORE);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());

  const storeRef = useRef(store);
  const revisionRef = useRef(revision);
  const userRef = useRef(user);
  const usersRef = useRef(directory);
  const roomsRef = useRef(rooms);
  const clockAnchorRef = useRef(null);
  storeRef.current = store;
  revisionRef.current = revision;
  userRef.current = user;
  usersRef.current = directory;
  roomsRef.current = rooms;

  const applySnapshot = useCallback((snapshot) => {
    const parsed = ops.sanitizeStore(snapshot.store);
    if (!parsed.ok) throw new Error('The API returned invalid academic scheduling data.');

    const [date, time] = snapshot.campusNow.split('T');
    const wallClock = new Date(`${date}T${time}`);
    if (Number.isNaN(wallClock.getTime())) throw new Error('The API returned an invalid campus time.');

    storeRef.current = parsed.store;
    revisionRef.current = snapshot.revision;
    clockAnchorRef.current = { wallTime: wallClock.getTime(), receivedAt: Date.now() };
    setStore(parsed.store);
    setRevision(snapshot.revision);
    setNow(wallClock);
    setError('');
  }, []);

  const refreshAcademic = useCallback(async () => {
    if (!userRef.current) {
      storeRef.current = EMPTY_STORE;
      setStore(EMPTY_STORE);
      setRevision(0);
      setError('');
      setLoading(false);
      return { ok: true, store: EMPTY_STORE };
    }

    try {
      const snapshot = await academicApi.getAcademicSnapshot();
      applySnapshot(snapshot);
      return { ok: true, store: snapshot.store };
    } catch (requestError) {
      setError(requestError.message);
      return { ok: false, error: requestError.message };
    }
  }, [applySnapshot]);

  useEffect(() => {
    let active = true;
    if (!user) {
      storeRef.current = EMPTY_STORE;
      setStore(EMPTY_STORE);
      setRevision(0);
      setError('');
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    academicApi.getAcademicSnapshot()
      .then((snapshot) => {
        if (active) applySnapshot(snapshot);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.message);
        addToast({ title: 'Could not load academic schedules', message: requestError.message, tone: 'danger', duration: 8000 });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [user?.id, user?.role, addToast, applySnapshot]);

  useEffect(() => {
    const timer = setInterval(() => {
      const anchor = clockAnchorRef.current;
      if (anchor) setNow(new Date(anchor.wallTime + Date.now() - anchor.receivedAt));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const makeEnv = useCallback(() => ({
    now,
    actor: user ? { id: user.id, name: user.name, role: user.role } : null,
    bookings: [],
    rooms: roomsRef.current,
    users: usersRef.current,
  }), [now, user]);

  const run = useCallback(async (name, args) => {
    if (!userRef.current) return { ok: false, error: 'Sign in before changing academic schedules.' };
    try {
      const response = await academicApi.runAcademicAction(name, args, revisionRef.current);
      const parsed = ops.sanitizeStore(response.store);
      if (!parsed.ok) throw new Error('The API returned invalid academic scheduling data.');

      storeRef.current = parsed.store;
      revisionRef.current = response.revision;
      setStore(parsed.store);
      setRevision(response.revision);
      const [date, time] = response.campusNow.split('T');
      const wallClock = new Date(`${date}T${time}`);
      if (!Number.isNaN(wallClock.getTime())) {
        clockAnchorRef.current = { wallTime: wallClock.getTime(), receivedAt: Date.now() };
        setNow(wallClock);
      }
      const { store: _store, revision: _revision, campusNow: _campusNow, ...result } = response.result;
      return result;
    } catch (requestError) {
      if (requestError.code === 'ACADEMIC_STATE_CHANGED') await refreshAcademic();
      return {
        ok: false,
        error: requestError instanceof ApiError ? requestError.message : requestError.message || 'The request could not be completed.',
        code: requestError.code,
        fieldErrors: requestError.fieldErrors ?? {},
      };
    }
  }, [refreshAcademic]);

  const actions = useMemo(() => ({
    createSemester: (args) => run('createSemester', args),
    updateSemester: (args) => run('updateSemester', args),
    setSemesterStatus: (args) => run('setSemesterStatus', args),
    createSchedule: (args) => run('createSchedule', args),
    updateSchedule: (args) => run('updateSchedule', args),
    setScheduleStatus: (args) => run('setScheduleStatus', args),
    cancelSchedule: (args) => run('cancelSchedule', args),
    cancelOccurrenceByTeacher: (args) => run('cancelOccurrenceByTeacher', args),
    cancelOccurrenceByAdmin: (args) => run('cancelOccurrenceByAdmin', args),
    changeOccurrenceRoom: (args) => run('changeOccurrenceRoom', args),
    rescheduleOccurrence: (args) => run('rescheduleOccurrence', args),
    assignSubstitute: (args) => run('assignSubstitute', args),
    previewSchedule: (args) => ops.previewSchedule(storeRef.current, args, makeEnv()),
    previewOccurrence: (args) => ops.previewOccurrenceChange(storeRef.current, args, makeEnv()),
  }), [run, makeEnv]);

  const getStore = useCallback(() => storeRef.current, []);
  const value = useMemo(() => ({
    store,
    revision,
    loading,
    error,
    now,
    semesters: store.semesters,
    schedules: store.schedules,
    occurrences: store.occurrences,
    getStore,
    refreshAcademic,
    actions,
  }), [store, revision, loading, error, now, getStore, refreshAcademic, actions]);

  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>;
}

export function useAcademic() {
  const ctx = useContext(AcademicContext);
  if (!ctx) throw new Error('useAcademic must be used inside <AcademicProvider>');
  return ctx;
}
