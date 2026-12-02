import { useApp } from '../../context/AppContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';

// Booking changes are persisted and audited by the backend.
export default function useAdminActions() {
  const { addToast } = useApp();
  const { decideBooking, adminCancelBooking } = useBookings();

  const done = async (request, toast) => {
    const res = await request;
    if (res.ok) {
      addToast(toast);
    } else {
      addToast({ title: 'Action failed', message: res.error, tone: 'danger' });
    }
    return res;
  };

  return {
    approve: (b) => done(
      decideBooking(b.id, 'approve'),
      { title: 'Booking approved', message: `${b.bookingId || b.id} is now confirmed.`, tone: 'success' }
    ),
    reject: (b, note) => done(
      decideBooking(b.id, 'reject', note),
      { title: 'Request rejected', message: `${b.bookingId || b.id} was rejected.`, tone: 'warning' }
    ),
    cancel: (b, note) => done(
      adminCancelBooking(b.id, note),
      { title: 'Booking cancelled', message: `${b.bookingId || b.id} has been released.`, tone: 'warning' }
    ),
  };
}
