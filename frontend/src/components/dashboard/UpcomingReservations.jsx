import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, Clock, QrCode } from 'lucide-react';
import Panel from './Panel.jsx';
import { Badge, Button } from '../ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { STATUS_META, startOf } from '../../utils/bookings.js';
import { dayLabel, startsIn } from '../../utils/format.js';

export default function UpcomingReservations() {
  const { myBookings } = useBookings();
  const { getRoom } = useRooms();
  const list = myBookings
    .filter((b) => b.eff === 'pending' || b.eff === 'approved')
    .sort((a, b) => startOf(a) - startOf(b))
    .slice(0, 4);

  return (
    <Panel
      title="UPCOMING RESERVATIONS"
      icon={CalendarClock}
      action={
        <Link to="/dashboard/bookings" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">
          View all <ArrowRight size={13} />
        </Link>
      }
    >
      {list.length ? (
        <ul className="space-y-3">
          {list.map((b) => {
            const room = getRoom(b.roomId);
            const start = startOf(b);
            const meta = STATUS_META[b.eff];
            return (
              <li key={b.id} className="flex items-center gap-3 rounded-md border border-line bg-panel/60 p-3 transition-colors hover:border-crimson/40 sm:gap-4">
                <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-md border border-crimson/40 bg-crimson-soft">
                  <span className="font-display text-xl font-bold leading-none text-ink">{start.getDate()}</span>
                  <span className="mt-1 text-[0.65rem] tracking-widest text-mute">{start.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-semibold text-ink sm:text-base">{room?.name}</p>
                  <p className="truncate text-xs">{room?.building} · {b.purpose}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-ink">
                    <Clock size={12} className="text-crimson" />
                    {dayLabel(start)} {b.start}-{b.end}
                    <span className="text-mute">· IN {startsIn(start)}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                  <Link to={`/dashboard/qr?booking=${b.bookingId || b.id}`} aria-label={`Check in for ${room?.name}`}
                    className="rounded border border-line p-1.5 text-mute transition-colors hover:border-crimson/60 hover:text-ink">
                    <QrCode size={15} />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="py-8 text-center">
          <p className="text-sm">No upcoming reservations.</p>
          <Button to="/rooms" size="sm" className="mt-4">Book a room</Button>
        </div>
      )}
    </Panel>
  );
}
