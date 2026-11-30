import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, CalendarDays, Clock, Search, SearchX, Users, LayoutGrid, RotateCcw } from 'lucide-react';
import PageTransition from '../components/PageTransition.jsx';
import RoomCard from '../components/rooms/RoomCard.jsx';
import { Button, Card, Input, SectionHeading, Select } from '../components/ui/index.js';
import { ROOM_TYPES, typeLabel } from '../data/rooms.js';
import { useRooms } from '../context/RoomContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBookings } from '../context/BookingContext.jsx';
import { CLOSE_HOUR, OPEN_HOUR, MAX_DAYS, addDays, fmtDate, fromISO, minuteLabel, minutesOf, toISO } from '../utils/time.js';
import { rangeIsAvailable, serverDaySlots } from '../utils/serverAvailability.js';
import { useApp } from '../context/AppContext.jsx';

const TYPE_OPTS = [{ value: 'all', label: 'All types' }, ...ROOM_TYPES];
const CAPACITY_OPTS = [
  { value: '0', label: 'Any capacity' }, { value: '10', label: '10+ seats' }, { value: '30', label: '30+ seats' },
  { value: '50', label: '50+ seats' }, { value: '100', label: '100+ seats' },
];
const AVAIL = [{ value: 'all', label: 'All' }, { value: 'available', label: 'Available' }, { value: 'booked', label: 'Booked' }];

export default function Rooms() {
  const { user } = useAuth();
  const { myBookings, now } = useBookings();
  const { rooms, buildings, loading: roomsLoading, error: roomsError, getAvailability, refreshRooms } = useRooms();
  const { addToast } = useApp();
  const [availabilityByRoom, setAvailabilityByRoom] = useState({});
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState('');
  const policy = Object.values(availabilityByRoom).find((availability) => availability.bookingPolicy)?.bookingPolicy;
  const maxAdvanceDays = policy?.maxAdvanceDays ?? MAX_DAYS;
  const availabilityConfig = Object.values(availabilityByRoom).find((availability) => availability.operatingHours);
  const slotMinutes = policy?.slotMinutes ?? 30;
  const openMinutes = minutesOf(availabilityConfig?.operatingHours.open ?? `${String(OPEN_HOUR).padStart(2, '0')}:00`);
  const closeMinutes = minutesOf(availabilityConfig?.operatingHours.close ?? `${String(CLOSE_HOUR).padStart(2, '0')}:00`);
  const timeOptions = (start, end) => {
    const options = [];
    for (let minute = start; minute <= end; minute += slotMinutes) {
      options.push({ value: minuteLabel(minute), label: minuteLabel(minute) });
    }
    return [{ value: '', label: 'Any time' }, ...options];
  };
  const startOptions = timeOptions(openMinutes, closeMinutes - slotMinutes);
  const endOptions = timeOptions(openMinutes + slotMinutes, closeMinutes);
  const BUILDING_OPTS = [{ value: 'all', label: 'All buildings' }, ...buildings.map((b) => ({ value: b, label: b }))];
  const browserTodayISO = toISO(now);
  const serverTodayISO = Object.values(availabilityByRoom).find((availability) => availability.campusToday)?.campusToday;
  const todayISO = serverTodayISO ?? browserTodayISO;
  const initial = { q: '', type: 'all', building: 'all', capacity: '0', date: todayISO, start: '', end: '', availability: 'all' };
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  useEffect(() => {
    if (f.date < todayISO) setF((current) => ({ ...current, date: todayISO }));
  }, [f.date, todayISO]);

  const date = f.date && f.date >= todayISO ? f.date : todayISO;
  const timeError = f.start && f.end && minutesOf(f.end) <= minutesOf(f.start) ? 'End must be after start.' : '';
  const range = useMemo(() => {
    if (!f.start) return null;
    const s = minutesOf(f.start);
    const e = f.end ? minutesOf(f.end) : Math.min(s + slotMinutes, closeMinutes);
    return e > s ? { s, e, startTime: f.start, endTime: f.end || minuteLabel(e) } : null;
  }, [f.start, f.end, slotMinutes, closeMinutes]);

  useEffect(() => {
    let active = true;
    if (roomsLoading || roomsError) {
      setAvailabilityLoading(false);
      return () => { active = false; };
    }
    setAvailabilityLoading(true);
    Promise.all(rooms.map(async (room) => {
      try {
        return [room.id, await getAvailability(room.id, date)];
      } catch (error) {
        return [room.id, { error: error.message }];
      }
    })).then((entries) => {
      if (!active) return;
      const failures = entries.filter(([, value]) => value.error);
      setAvailabilityByRoom(Object.fromEntries(entries.filter(([, value]) => !value.error)));
      setAvailabilityError(failures[0]?.[1].error ?? '');
      if (failures.length) {
        addToast({ title: 'Availability could not be loaded', message: failures[0][1].error, tone: 'danger' });
      }
      setAvailabilityLoading(false);
    });
    return () => { active = false; };
  }, [rooms, roomsLoading, roomsError, date, getAvailability, addToast]);

  const results = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return rooms.filter((r) => {
      if (f.type !== 'all' && r.type !== f.type) return false;
      if (f.building !== 'all' && r.building !== f.building) return false;
      if (r.capacity < Number(f.capacity)) return false;
      if (!q) return true;
      return [r.name, r.roomId, r.building, typeLabel(r.type), ...r.facilities].some((v) => v.toLowerCase().includes(q));
    })
      .map((room) => {
        const data = availabilityByRoom[room.id];
        if (room.status !== 'available' || !data?.isBookable) return { room, free: [], status: 'offline' };
        const free = serverDaySlots(room, date, data, myBookings, now).filter((slot) => slot.state === 'free').map((slot) => slot.hour);
        const ok = range ? rangeIsAvailable(data, range.startTime, range.endTime) : free.length > 0;
        return { room, free, status: ok ? 'available' : 'booked' };
      })
      .filter((r) => f.availability === 'all' || r.status === f.availability);
  }, [f, date, range, availabilityByRoom, myBookings, now, rooms]);

  const dirty = JSON.stringify(f) !== JSON.stringify(initial);

  return (
    <PageTransition>
      <SectionHeading
        as="h1"
        title="EXPLORE ROOMS"
        subtitle="Filter by room details and time. The server rechecks availability when you submit a booking."
      />

      <Card variant="glass" className="mt-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input className="sm:col-span-2" label="Search" icon={Search} placeholder="Room name, ID, building or facility"
            value={f.q} onChange={set('q')} />
          <Select label="Room type" icon={LayoutGrid} options={TYPE_OPTS} value={f.type} onChange={set('type')} />
          <Select label="Building" icon={Building2} options={BUILDING_OPTS} value={f.building} onChange={set('building')} />
          <Select label="Capacity" icon={Users} options={CAPACITY_OPTS} value={f.capacity} onChange={set('capacity')} />
          <Input label="Date" icon={CalendarDays} type="date" min={todayISO} max={toISO(addDays(fromISO(todayISO), maxAdvanceDays))}
            value={f.date} onChange={set('date')} />
          <Select label="From" icon={Clock} options={startOptions} value={f.start} onChange={set('start')} />
          <Select label="Until" icon={Clock} options={endOptions} value={f.end} onChange={set('end')} error={timeError} />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/5 pt-5">
          <div role="radiogroup" aria-label="Availability" className="flex rounded-md border border-line p-0.5">
            {AVAIL.map((a) => (
              <button
                key={a.value}
                role="radio"
                aria-checked={f.availability === a.value}
                onClick={() => setF((s) => ({ ...s, availability: a.value }))}
                className={`rounded px-4 py-1.5 font-display text-xs tracking-wider transition-colors ${
                  f.availability === a.value ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'
                }`}
              >
                {a.label.toUpperCase()}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => setF(initial)} disabled={!dirty}>Reset filters</Button>
        </div>
      </Card>

      {!roomsError && !availabilityError && !roomsLoading && !availabilityLoading && (
        <p className="mt-8 font-display text-xs tracking-[0.16em] text-mute" aria-live="polite">
          {results.length} {results.length === 1 ? 'ROOM' : 'ROOMS'} FOUND // {fmtDate(date).toUpperCase()}
          {range && ` // ${range.startTime}-${range.endTime}`}
        </p>
      )}

      {roomsError ? (
        <Card role="alert" variant="glass" className="mt-8 flex flex-col items-center gap-4 py-12 text-center">
          <h2 className="text-xl text-ink">Room catalogue unavailable</h2>
          <p className="max-w-lg text-sm">{roomsError}</p>
          <Button variant="secondary" onClick={refreshRooms}>Retry</Button>
        </Card>
      ) : roomsLoading || availabilityLoading ? (
        <p role="status" className="mt-8 text-center text-sm text-mute">Loading live room availability…</p>
      ) : availabilityError ? (
        <Card role="alert" variant="glass" className="mt-8 flex flex-col items-center gap-4 py-12 text-center">
          <h2 className="text-xl text-ink">Availability could not be loaded</h2>
          <p className="max-w-lg text-sm">{availabilityError}</p>
          <Button variant="secondary" onClick={refreshRooms}>Retry</Button>
        </Card>
      ) : results.length ? (
        <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((r, i) => (
            <RoomCard key={r.room.id} {...r} range={range} date={date} index={i} />
          ))}
        </div>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <Card variant="glass" className="mt-4 flex flex-col items-center py-14 text-center">
            <SearchX size={36} className="text-crimson" />
            <h3 className="mt-4 text-ink">No rooms match these filters</h3>
            <p className="mt-1 max-w-sm text-sm">Try a different time, a lower capacity or clear the filters.</p>
            <Button variant="secondary" className="mt-6" onClick={() => setF(initial)}>Reset filters</Button>
          </Card>
        </motion.div>
      )}
    </PageTransition>
  );
}
