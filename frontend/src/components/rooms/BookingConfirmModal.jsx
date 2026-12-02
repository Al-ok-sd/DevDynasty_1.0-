import { useNavigate } from 'react-router-dom';
import { CalendarCheck, Hourglass, QrCode } from 'lucide-react';
import { Badge, Button, Modal } from '../ui/index.js';
import { STATUS_META } from '../../utils/bookings.js';
import { fmtDate } from '../../utils/time.js';

export default function BookingConfirmModal({ booking, room, onClose }) {
  const navigate = useNavigate();
  const pending = booking?.status === 'pending';
  const meta = booking ? STATUS_META[booking.status] : null;
  const go = (to) => {
    onClose();
    navigate(to);
  };

  return (
    <Modal open={!!booking} onClose={onClose} label="Reservation confirmation">
      {booking && (
        <div>
          <div className="text-center">
            <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full border ${pending ? 'border-warn/50 bg-warn/10 text-warn' : 'border-ok/50 bg-ok/10 text-ok'}`}>
              {pending ? <Hourglass size={26} /> : <CalendarCheck size={26} />}
            </span>
            <h2 className="mt-4 text-xl sm:text-2xl">{pending ? 'REQUEST SUBMITTED' : 'RESERVATION CONFIRMED'}</h2>
            <p className="mt-2 text-sm">
              {pending ? 'Your request is awaiting approval. The slot is held for you in the meantime.' : 'Your room is booked. Scan the QR code on the room door within 10 minutes of the start time to check in, or the booking is released.'}
            </p>
          </div>

          <dl className="mt-6 divide-y divide-white/5 rounded-md border border-line bg-panel/60 px-4 text-sm">
            {[
              ['Booking ID', booking.id],
              ['Room', `${room.name} (${room.id})`],
              ['Date', fmtDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })],
              ['Time', `${booking.start} - ${booking.end}`],
              ['Participants', booking.participants],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt>{k}</dt>
                <dd className="text-right text-ink">{v}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between py-2.5">
              <dt>Status</dt>
              <dd><Badge tone={meta.tone}>{meta.label}</Badge></dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-col gap-3">
            <Button icon={QrCode} onClick={() => go(`/dashboard/qr?booking=${booking.bookingId || booking.id}`)}>CHECK-IN GUIDE</Button>
            <Button variant="secondary" onClick={() => go('/dashboard/bookings')}>VIEW MY BOOKINGS</Button>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
