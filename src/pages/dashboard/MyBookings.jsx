import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { CalendarX2, RotateCcw } from 'lucide-react';
import BookingCard from '../../components/bookings/BookingCard.jsx';
import { Badge, Button, Card, Modal, SectionHeading } from '../../components/ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { CATEGORIES, STATUS_META, startOf } from '../../utils/bookings.js';
import { useRooms } from '../../context/RoomContext.jsx';
import { fmtDate } from '../../utils/time.js';

export default function MyBookings() {
  const { myBookings, now, cancelBooking, resetDemoData } = useBookings();
  const { addToast } = useApp();
  const { getRoom } = useRooms();
  const [tab, setTab] = useState('upcoming');
  const [target, setTarget] = useState(null);

  const cat = CATEGORIES.find((c) => c.key === tab);
  const ascending = ['upcoming', 'pending', 'approved'].includes(tab);
  const list = myBookings
    .filter((b) => cat.test(b.eff))
    .sort((a, b) => (ascending ? startOf(a) - startOf(b) : startOf(b) - startOf(a)));

  const confirmCancel = () => {
    const res = cancelBooking(target.id);
    addToast(res.ok
      ? { title: 'Booking cancelled', message: `${target.id} has been released.`, tone: 'success' }
      : { title: 'Could not cancel', message: res.error, tone: 'danger' });
    setTarget(null);
  };
  const targetRoom = target && getRoom(target.roomId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading as="h1" title="MY BOOKINGS" subtitle="Track requests, approvals and past reservations."
          className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />
        <Button to="/rooms" size="sm">Book a room</Button>
      </div>

      <div role="tablist" aria-label="Booking categories" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {CATEGORIES.map((c) => {
          const count = myBookings.filter((b) => c.test(b.eff)).length;
          const active = tab === c.key;
          return (
            <button key={c.key} role="tab" aria-selected={active} onClick={() => setTab(c.key)}
              className={`flex shrink-0 items-center gap-2 rounded-md border px-3.5 py-2 font-display text-xs tracking-wider transition-colors ${
                active ? 'border-crimson bg-crimson-soft text-ink shadow-glow' : 'border-line text-mute hover:text-ink'
              }`}>
              {c.label.toUpperCase()}
              <span className={`rounded px-1.5 text-[0.7rem] ${active ? 'bg-crimson text-white' : 'bg-white/5'}`}>{count}</span>
            </button>
          );
        })}
      </div>

      {list.length ? (
        <ul className="space-y-4">
          <AnimatePresence initial={false}>
            {list.map((b, i) => (
              <BookingCard key={b.id} booking={b} now={now} onCancel={setTarget} index={i} />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <Card variant="glass" className="flex flex-col items-center py-14 text-center">
          <CalendarX2 size={34} className="text-crimson" />
          <h3 className="mt-4 text-ink">No {cat.label.toLowerCase()} bookings</h3>
          <p className="mt-1 text-sm">Bookings in this category will appear here.</p>
        </Card>
      )}

      <div className="flex justify-end pt-4">
        <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => { resetDemoData(); addToast({ title: 'Demo data reset', tone: 'info' }); }}>
          Reset demo data
        </Button>
      </div>

      <Modal open={!!target} onClose={() => setTarget(null)} label="Cancel reservation">
        {target && (
          <div>
            <h2 className="text-xl sm:text-2xl">CANCEL RESERVATION?</h2>
            <p className="mt-2 text-sm">This releases the room for other users. This cannot be undone.</p>
            <dl className="mt-5 divide-y divide-white/5 rounded-md border border-line bg-panel/60 px-4 text-sm">
              {[['Booking ID', target.id], ['Room', targetRoom?.name], ['When', `${fmtDate(target.date)}, ${target.start}-${target.end}`]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5"><dt>{k}</dt><dd className="text-right text-ink">{v}</dd></div>
              ))}
              <div className="flex items-center justify-between py-2.5">
                <dt>Status</dt><dd><Badge tone={STATUS_META[target.eff].tone}>{STATUS_META[target.eff].label}</Badge></dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
              <Button className="flex-1" onClick={confirmCancel}>CANCEL BOOKING</Button>
              <Button className="flex-1" variant="secondary" onClick={() => setTarget(null)}>KEEP BOOKING</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
