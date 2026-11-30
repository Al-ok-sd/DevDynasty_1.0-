import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useRooms } from './RoomContext.jsx';
import { useSettings } from './SettingsContext.jsx';
import { useAudit } from './AuditContext.jsx';
import { buildSeed } from '../data/seedBookings.js';
import { NOSHOW_NOTE, adminCanCancel, adminCanDecide, canCancel, effectiveStatus, isNoShow, nextId, validateBookingForm } from '../utils/bookings.js';
import { evaluateCheckIn } from '../utils/checkin.js';

// Frontend-only mock persistence (localStorage). Bookings of all users live in one list so overlap checks work.
const KEY = 'campusspace.bookings.v3';
const BookingContext = createContext(null);

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fall through to seed */
  }
  return buildSeed();
}

export function BookingProvider({ children }) {
  const { user } = useAuth();
  const { getRoom, roomName } = useRooms();
  const { settings } = useSettings();
  const { log } = useAudit();
  const [bookings, setBookings] = useState(load);
  const noShowLogged = useRef(new Set());
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(bookings));
    } catch {
      /* ignore */
    }
  }, [bookings]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === KEY && e.newValue) setBookings(JSON.parse(e.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Automatic release: approved bookings nobody checked in to within 10 minutes of the start time are cancelled.
  useEffect(() => {
    const t = new Date();
    const lapsed = bookings.filter((b) => isNoShow(b, t));
    if (!lapsed.length) return;
    const stamp = t.toISOString();
    setBookings((list) => list.map((b) => (isNoShow(b, t) ? { ...b, status: 'cancelled', note: NOSHOW_NOTE, updatedAt: stamp } : b)));
    lapsed.forEach((b) => {
      if (noShowLogged.current.has(b.id)) return;
      noShowLogged.current.add(b.id);
      log({ type: 'booking', severity: 'warning', actor: 'system', message: `Auto-cancelled ${b.id} (${roomName(b.roomId)}): no check-in within 10 minutes` });
    });
  }, [now, bookings, log, roomName]);

  const myBookings = useMemo(
    () => (user ? bookings.filter((b) => b.userId === user.id).map((b) => ({ ...b, eff: effectiveStatus(b, now) })) : []),
    [bookings, user, now]
  );

  const patch = (id, fields) => {
    const stamp = new Date().toISOString();
    setBookings((list) => list.map((x) => (x.id === id ? { ...x, ...fields, updatedAt: stamp } : x)));
  };

  const createBooking = useCallback(
    (input) => {
      if (!user) return { ok: false, error: 'You must be logged in to reserve a room.' };
      const flag = (severity, message) => log({ type: 'booking', tag: 'suspicious_booking', severity, actor: user.email, message });
      if (user.role === 'admin') {
        flag('warning', 'Blocked booking attempt by an administrator account');
        return { ok: false, error: 'Administrator accounts cannot create reservations.' };
      }
      if (settings.lockdown) {
        flag('warning', 'Blocked booking attempt during lockdown');
        return { ok: false, error: 'Lockdown active: new reservations are paused by an administrator.' };
      }
      const room = getRoom(input.roomId);
      if (!room) return { ok: false, error: 'Room not found.' };
      const t = new Date();
      const errors = validateBookingForm(input, room, { bookings, userId: user.id, now: t });
      const first = Object.values(errors)[0];
      if (first) {
        if (errors.range) flag('warning', `Blocked booking attempt: ${errors.range}`);
        return { ok: false, error: first };
      }
      const recent = bookings.filter((b) => b.userId === user.id && t - new Date(b.createdAt) < 10 * 60000).length;
      if (recent >= 4) flag('warning', `Rapid booking activity: ${recent + 1} requests in 10 minutes`);

      let needsApproval = room.requiresApproval || settings.requireApprovalAll;
      if (needsApproval && user.role === 'teacher' && settings.autoApproveTeachers) needsApproval = false;

      const booking = {
        id: nextId(bookings),
        roomId: room.id,
        userId: user.id,
        userName: user.name,
        studentId: user.studentId,
        date: input.date,
        start: input.start,
        end: input.end,
        purpose: input.purpose.trim(),
        participants: Number(input.participants),
        status: needsApproval ? 'pending' : 'approved',
        createdAt: t.toISOString(),
        updatedAt: t.toISOString(),
      };
      setBookings((b) => [...b, booking]);
      log({ type: 'booking', actor: user.email, message: `Created ${booking.id} (${room.name}), ${needsApproval ? 'pending approval' : 'approved'}` });
      return { ok: true, booking };
    },
    [bookings, user, getRoom, settings, log]
  );

  const cancelBooking = useCallback(
    (id) => {
      const b = bookings.find((x) => x.id === id);
      if (!b || b.userId !== user?.id) return { ok: false, error: 'Booking not found.' };
      if (!canCancel(b, new Date())) return { ok: false, error: 'This booking can no longer be cancelled.' };
      patch(id, { status: 'cancelled' });
      log({ type: 'booking', actor: user.email, message: `Cancelled ${id} (${roomName(b.roomId)})` });
      return { ok: true };
    },
    [bookings, user, roomName, log]
  );

  // ---- admin actions ----
  const decideBooking = useCallback(
    (id, decision, note) => {
      const b = bookings.find((x) => x.id === id);
      if (!b) return { ok: false, error: 'Booking not found.' };
      if (!adminCanDecide(b, new Date())) return { ok: false, error: 'Only pending requests that have not started can be decided.' };
      patch(id, { status: decision === 'approve' ? 'approved' : 'rejected', ...(note ? { note } : {}) });
      return { ok: true, booking: b };
    },
    [bookings]
  );

  const adminCancelBooking = useCallback(
    (id, note) => {
      const b = bookings.find((x) => x.id === id);
      if (!b) return { ok: false, error: 'Booking not found.' };
      if (!adminCanCancel(b, new Date())) return { ok: false, error: 'This booking can no longer be cancelled.' };
      patch(id, { status: 'cancelled', note: note || 'Cancelled by an administrator.' });
      return { ok: true, booking: b };
    },
    [bookings]
  );

  // Used when a room is deleted: cancels its live bookings and returns how many were affected.
  const cancelRoomBookings = useCallback(
    (roomId, note) => {
      const t = new Date();
      const stamp = t.toISOString();
      const affected = bookings.filter((b) => b.roomId === roomId && adminCanCancel(b, t)).length;
      setBookings((list) =>
        list.map((b) => (b.roomId === roomId && adminCanCancel(b, t) ? { ...b, status: 'cancelled', note, updatedAt: stamp } : b))
      );
      return affected;
    },
    [bookings]
  );

  // Room check-in: the user scanned a room's door QR and confirmed with a booking ID.
  const checkIn = useCallback(
    ({ roomId, bookingId }) => {
      if (!user) return { ok: false, code: 'auth', message: 'Sign in to check in.' };
      const t = new Date();
      const res = evaluateCheckIn({ roomId, bookingId, userId: user.id, bookings, now: t, getRoom });
      const roomLabel = getRoom(roomId)?.name ?? roomId;
      if (res.ok && !res.already) {
        patch(res.booking.id, { checkedInAt: t.toISOString() });
        log({ type: 'qr', tag: 'qr', actor: user.email, message: `Room check-in: ${res.booking.id} (${roomLabel})` });
      } else if (!res.ok) {
        if (res.code === 'late' && res.booking?.status === 'approved') {
          patch(res.booking.id, { status: 'cancelled', note: NOSHOW_NOTE });
        }
        log({
          type: 'qr', tag: 'qr', actor: user.email,
          severity: res.code === 'not_found' || res.code === 'not_yours' || res.code === 'wrong_room' ? 'critical' : 'warning',
          message: `Check-in denied: ${bookingId.trim().toUpperCase() || 'no ID'} at ${roomLabel} - ${res.message}`,
        });
      }
      return res;
    },
    [bookings, user, getRoom, log]
  );

  const resetDemoData = useCallback(() => setBookings(buildSeed()), []);

  const value = useMemo(
    () => ({ bookings, myBookings, now, createBooking, cancelBooking, decideBooking, adminCancelBooking, cancelRoomBookings, checkIn, resetDemoData }),
    [bookings, myBookings, now, createBooking, cancelBooking, decideBooking, adminCancelBooking, cancelRoomBookings, checkIn, resetDemoData]
  );
  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

export function useBookings() {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error('useBookings must be used inside <BookingProvider>');
  return ctx;
}
