import { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { CheckCircle2, Clock, History, Search, XCircle } from 'lucide-react';
import BookingCard from '../../components/bookings/BookingCard.jsx';
import { Card, Input, SectionHeading } from '../../components/ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { startOf } from '../../utils/bookings.js';
import { hourOf } from '../../utils/time.js';

const FILTERS = [
  { key: 'all', label: 'All' }, { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' }, { key: 'rejected', label: 'Rejected' },
];

export default function BookingHistory() {
  const { myBookings, now } = useBookings();
  const { roomName } = useRooms();
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');

  const history = useMemo(() => myBookings.filter((b) => ['completed', 'cancelled', 'rejected'].includes(b.eff)), [myBookings]);
  const completed = history.filter((b) => b.eff === 'completed');
  const hours = completed.reduce((s, b) => s + hourOf(b.end) - hourOf(b.start), 0);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return history
      .filter((b) => (status === 'all' || b.eff === status) && (!s || [b.id, b.purpose, roomName(b.roomId)].some((v) => v.toLowerCase().includes(s))))
      .sort((a, b) => startOf(b) - startOf(a));
  }, [history, status, q, roomName]);

  const stats = [
    { label: 'COMPLETED', value: completed.length, icon: CheckCircle2, color: 'text-ok' },
    { label: 'HOURS BOOKED', value: hours, icon: Clock, color: 'text-ember' },
    { label: 'CANCELLED', value: history.filter((b) => b.eff === 'cancelled').length, icon: XCircle, color: 'text-warn' },
    { label: 'REJECTED', value: history.filter((b) => b.eff === 'rejected').length, icon: History, color: 'text-crimson' },
  ];

  return (
    <div className="space-y-6">
      <SectionHeading as="h1" title="BOOKING HISTORY" subtitle="Every completed, cancelled and rejected reservation."
        className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} variant="glass" hud>
            <div className="flex items-start justify-between"><span className="hud-label">{s.label}</span><s.icon size={18} className={s.color} /></div>
            <p className="mt-3 font-display text-3xl font-bold text-ink">{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div role="tablist" aria-label="History filter" className="flex rounded-md border border-line p-0.5">
          {FILTERS.map((f) => (
            <button key={f.key} role="tab" aria-selected={status === f.key} onClick={() => setStatus(f.key)}
              className={`rounded px-3.5 py-1.5 font-display text-xs tracking-wider transition-colors ${status === f.key ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>
              {f.label.toUpperCase()}
            </button>
          ))}
        </div>
        <Input className="w-full sm:w-72" icon={Search} placeholder="Search room, ID or purpose" aria-label="Search history" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {list.length ? (
        <ul className="space-y-4">
          <AnimatePresence initial={false}>
            {list.map((b, i) => <BookingCard key={b.id} booking={b} now={now} index={i} />)}
          </AnimatePresence>
        </ul>
      ) : (
        <Card variant="glass" className="flex flex-col items-center py-14 text-center">
          <History size={34} className="text-crimson" />
          <h3 className="mt-4 text-ink">Nothing here yet</h3>
          <p className="mt-1 text-sm">Past bookings matching this filter will appear here.</p>
        </Card>
      )}
    </div>
  );
}
