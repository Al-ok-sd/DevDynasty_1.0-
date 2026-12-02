import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Clock, DoorOpen, ScanLine, Users, X } from 'lucide-react';
import { Badge, Button } from '../ui/index.js';
import { useRooms } from '../../context/RoomContext.jsx';
import { STATUS_META, canCancel } from '../../utils/bookings.js';
import { fromISO } from '../../utils/time.js';

export default function BookingCard({ booking: b, now, onCancel, index = 0 }) {
  const { getRoom } = useRooms();
  const room = getRoom(b.roomId);
  const meta = STATUS_META[b.eff];
  const d = fromISO(b.date);

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.3, delay: Math.min(index, 6) * 0.04 }}
      className="surface flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-md border border-crimson/40 bg-crimson-soft">
        <span className="font-display text-2xl font-bold leading-none text-ink">{d.getDate()}</span>
        <span className="mt-1 text-[0.65rem] tracking-widest text-mute">{d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-display text-xs tracking-[0.14em] text-crimson">{b.bookingId || b.id}</p>
          <Badge tone={meta.tone}>{meta.label}</Badge>
        </div>
        <h3 className="mt-1.5 text-base text-ink sm:text-lg">
          {room ? <Link to={`/rooms/${room.id}`} className="hover:text-crimson">{room.name}</Link> : `${b.roomId} (removed)`}
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1.5 text-ink"><Clock size={13} className="text-crimson" />
            {d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, {b.start}-{b.end}
          </span>
          <span className="flex items-center gap-1.5"><Users size={13} /> {b.participants}</span>
        </p>
        <p className="mt-1 truncate text-xs">{b.purpose}</p>
        {b.note && <p className="mt-1 text-xs text-warn">Note: {b.note}</p>}
        {b.checkedInAt && <p className="mt-1 flex items-center gap-1.5 text-xs text-ok"><DoorOpen size={13} /> Checked in at {new Date(b.checkedInAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>}
        {b.status === 'pending' && b.eff === 'cancelled' && <p className="mt-1 text-xs text-mute">Auto-cancelled: not approved before start time.</p>}
      </div>

      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
        {b.eff === 'approved' && !b.checkedInAt && (
          <Button to={`/dashboard/qr?booking=${b.bookingId || b.id}`} variant="secondary" size="sm" icon={ScanLine}>CHECK IN</Button>
        )}
        {canCancel(b, now) && (
          <Button variant="ghost" size="sm" icon={X} onClick={() => onCancel(b)}>Cancel</Button>
        )}
      </div>
    </motion.li>
  );
}
