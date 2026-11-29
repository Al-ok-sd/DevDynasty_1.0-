import { useAuth } from '../../context/AuthContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';

// Approve / reject / cancel with audit logging and toasts, shared by several admin pages.
export default function useAdminActions() {
  const { user } = useAuth();
  const { log } = useAudit();
  const { addToast } = useApp();
  const { decideBooking, adminCancelBooking } = useBookings();
  const { roomName } = useRooms();
  const actor = user?.email ?? 'admin';

  const done = (res, b, verb, toast, severity = 'info') => {
    if (res.ok) {
      log({ type: 'booking', severity, actor, message: `${verb} ${b.id} (${roomName(b.roomId)}) for ${b.userName}` });
      addToast(toast);
    } else {
      addToast({ title: 'Action failed', message: res.error, tone: 'danger' });
    }
    return res;
  };

  return {
    approve: (b) =>
      done(decideBooking(b.id, 'approve'), b, 'Approved', { title: 'Booking approved', message: `${b.id} is now confirmed.`, tone: 'success' }),
    reject: (b, note) =>
      done(decideBooking(b.id, 'reject', note), b, 'Rejected', { title: 'Request rejected', message: `${b.id} was rejected.`, tone: 'warning' }, 'warning'),
    cancel: (b, note) =>
      done(adminCancelBooking(b.id, note), b, 'Cancelled', { title: 'Booking cancelled', message: `${b.id} has been released.`, tone: 'warning' }, 'warning'),
  };
}
