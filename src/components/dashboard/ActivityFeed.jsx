import { Ban, CalendarPlus, CheckCircle2, DoorOpen, History, Hourglass, XCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import Panel from './Panel.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { activityFeed } from '../../utils/bookings.js';

const KINDS = {
  booked: { icon: CalendarPlus, color: 'text-crimson border-crimson/40' },
  checkin: { icon: DoorOpen, color: 'text-ok border-ok/40' },
  pending: { icon: Hourglass, color: 'text-warn border-warn/40' },
  completed: { icon: CheckCircle2, color: 'text-ok border-ok/40' },
  cancelled: { icon: XCircle, color: 'text-mute border-line' },
  rejected: { icon: Ban, color: 'text-crimson border-crimson/40' },
};

export default function ActivityFeed() {
  const { myBookings, now } = useBookings();
  const { getRoom } = useRooms();
  const items = activityFeed(myBookings, now, getRoom);

  return (
    <Panel title="RECENT ACTIVITY" icon={History}>
      {items.length ? (
        <ol className="relative space-y-5">
          <span aria-hidden="true" className="absolute bottom-2 left-[17px] top-2 w-px bg-line" />
          {items.map((a, i) => {
            const k = KINDS[a.type];
            return (
              <motion.li key={a.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.08 }}
                className="relative flex items-start gap-3.5">
                <span className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-card ${k.color}`}><k.icon size={16} /></span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-sm font-medium text-ink">{a.title}</p>
                  <p className="truncate text-xs">{a.detail}</p>
                </div>
                <span className="shrink-0 pt-1 text-xs text-mute">{a.time}</span>
              </motion.li>
            );
          })}
        </ol>
      ) : (
        <p className="py-6 text-center text-sm">No activity yet.</p>
      )}
    </Panel>
  );
}
