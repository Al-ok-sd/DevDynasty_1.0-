import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ROOMS } from '../data/rooms.js';

// Rooms are editable by admins and persisted in localStorage.
// status: 'available' | 'unavailable' | 'maintenance'
const KEY = 'campusspace.rooms.v1';
const RoomContext = createContext(null);

const seedRooms = () => ROOMS.map((r) => ({ status: 'available', maintenanceNote: '', ...r }));

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fall through */
  }
  return seedRooms();
}

export function RoomProvider({ children }) {
  const [rooms, setRooms] = useState(load);
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(rooms));
    } catch {
      /* ignore */
    }
  }, [rooms]);

  // Other tabs may change room status (maintenance etc.); pick it up so availability checks never use stale rooms.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== KEY || !e.newValue) return;
      try {
        const next = JSON.parse(e.newValue);
        if (Array.isArray(next)) setRooms(next);
      } catch {
        /* ignore corrupted data */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const getRooms = useCallback(() => roomsRef.current, []); // always the latest rooms, even from a stale closure
  const getRoom = useCallback((id) => rooms.find((r) => r.id === id), [rooms]);
  const roomName = useCallback((id) => rooms.find((r) => r.id === id)?.name ?? id, [rooms]);
  const buildings = useMemo(() => [...new Set(rooms.map((r) => r.building))].sort(), [rooms]);

  const addRoom = useCallback(
    (data) => {
      if (rooms.some((r) => r.id.toLowerCase() === data.id.toLowerCase())) {
        return { ok: false, error: 'A room with this ID already exists.' };
      }
      setRooms((l) => [...l, { status: 'available', maintenanceNote: '', busy: 0.3, ...data }]);
      return { ok: true };
    },
    [rooms]
  );
  const updateRoom = useCallback((id, patch) => setRooms((l) => l.map((r) => (r.id === id ? { ...r, ...patch } : r))), []);
  const deleteRoom = useCallback((id) => setRooms((l) => l.filter((r) => r.id !== id)), []);
  const resetRooms = useCallback(() => setRooms(seedRooms()), []);

  const value = useMemo(
    () => ({ rooms, getRooms, getRoom, roomName, buildings, addRoom, updateRoom, deleteRoom, resetRooms }),
    [rooms, getRooms, getRoom, roomName, buildings, addRoom, updateRoom, deleteRoom, resetRooms]
  );
  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRooms() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRooms must be used inside <RoomProvider>');
  return ctx;
}
