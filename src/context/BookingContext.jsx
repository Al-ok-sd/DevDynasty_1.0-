import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as bookingApi from '../api/bookings.js';
import { useAuth } from './AuthContext.jsx';
import { useApp } from './AppContext.jsx';

const BookingContext = createContext(null);

export function BookingProvider({ children }) {
  const { user } = useAuth();
  const { addToast } = useApp();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const refreshBookings = useCallback(async () => {
    if (!user) {
      setBookings([]);
      setError('');
      setLoading(false);
      return { ok: true, bookings: [] };
    }

    setLoading(true);
    try {
      const result = user.role === 'admin'
        ? await bookingApi.listAllBookings()
        : await bookingApi.listMyBookings();
      setBookings(result.bookings);
      setError('');
      return { ok: true, bookings: result.bookings };
    } catch (error) {
      setError(error.message);
      addToast({ title: 'Could not load bookings', message: error.message, tone: 'danger', duration: 8000 });
      return { ok: false, error: error.message };
    } finally {
      setLoading(false);
    }
  }, [user, addToast]);

  useEffect(() => {
    refreshBookings();
  }, [refreshBookings]);

  const myBookings = useMemo(
    () => bookings.filter((booking) => booking.userId === user?.id).map((booking) => ({ ...booking, eff: booking.status })),
    [bookings, user]
  );

  const createBooking = useCallback(async (input) => {
    if (!user) return { ok: false, error: 'Sign in before booking a room.' };
    if (user.role === 'admin') return { ok: false, error: 'Administrator accounts cannot create reservations.' };
    try {
      const booking = await bookingApi.createBooking(input);
      setBookings((current) => [booking, ...current]);
      return { ok: true, booking };
    } catch (error) {
      return { ok: false, error: error.message, code: error.code, fieldErrors: error.fieldErrors };
    }
  }, [user]);

  const cancelBooking = useCallback(async (id, reason) => {
    try {
      const booking = await bookingApi.cancelBooking(id, reason);
      setBookings((current) => current.map((item) => item.id === booking.id ? booking : item));
      return { ok: true, booking };
    } catch (error) {
      return { ok: false, error: error.message, code: error.code };
    }
  }, []);

  const decideBooking = useCallback(async (id, decision, reason) => {
    try {
      const booking = await bookingApi.decideBooking(id, decision, reason);
      setBookings((current) => current.map((item) => item.id === booking.id ? booking : item));
      return { ok: true, booking };
    } catch (error) {
      return { ok: false, error: error.message, code: error.code };
    }
  }, []);

  const adminCancelBooking = useCallback((id, reason) => cancelBooking(id, reason), [cancelBooking]);

  const checkIn = useCallback(async ({ roomToken, bookingId }) => {
    try {
      const result = await bookingApi.confirmCheckIn(roomToken, bookingId);
      await refreshBookings();
      return { ok: true, booking: result.booking };
    } catch (error) {
      return { ok: false, code: error.code, message: error.message };
    }
  }, [refreshBookings]);

  const identifyRoom = useCallback(async (roomToken) => {
    try {
      const result = await bookingApi.identifyRoom(roomToken);
      return { ok: true, room: result.room };
    } catch (error) {
      return { ok: false, code: error.code, error: error.message };
    }
  }, []);

  const getEligibleBooking = useCallback(async (roomToken) => {
    try {
      const result = await bookingApi.getEligibleBooking(roomToken);
      return { ok: true, booking: result.booking };
    } catch (error) {
      return { ok: false, code: error.code, error: error.message };
    }
  }, []);

  const value = useMemo(() => ({
    bookings,
    availability: { bookings, academic: null },
    loading,
    error,
    now,
    myBookings,
    refreshBookings,
    createBooking,
    cancelBooking,
    decideBooking,
    adminCancelBooking,
    checkIn,
    identifyRoom,
    getEligibleBooking,
  }), [
    bookings, loading, error, now, myBookings, refreshBookings, createBooking, cancelBooking,
    decideBooking, adminCancelBooking, checkIn, identifyRoom, getEligibleBooking,
  ]);

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}

export function useBookings() {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error('useBookings must be used inside <BookingProvider>');
  return ctx;
}
