import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Building2, CalendarRange, ClipboardList, Layers, Timer, Users, Wrench } from 'lucide-react';
import PageTransition from '../components/PageTransition.jsx';
import Panel from '../components/dashboard/Panel.jsx';
import RoomImage from '../components/rooms/RoomImage.jsx';
import WeeklyCalendar, { MAX_WEEKS } from '../components/rooms/WeeklyCalendar.jsx';
import BookingForm from '../components/rooms/BookingForm.jsx';
import BookingConfirmModal from '../components/rooms/BookingConfirmModal.jsx';
import { Badge, Button, Card } from '../components/ui/index.js';
import { floorLabel, typeLabel } from '../data/rooms.js';
import { facilityInfo } from '../data/facilities.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useBookings } from '../context/BookingContext.jsx';
import { useRooms } from '../context/RoomContext.jsx';
import { serverDaySlots, rangeIsAvailable } from '../utils/serverAvailability.js';
import { DAY_MS, MAX_DAYS, MAX_HOURS, addDays, durationLabel, fmtDate, fromISO, hourLabel, minutesOf, toISO } from '../utils/time.js';
import { useApp } from '../context/AppContext.jsx';

export default function RoomDetails() {
  const { roomId } = useParams();
  const { getRoom, getAvailability, loading: roomsLoading, error: roomsError, refreshRooms } = useRooms();
  const room = getRoom(roomId);
  const [params] = useSearchParams();
  const location = useLocation();
  const { user } = useAuth();
  const { myBookings, now, createBooking } = useBookings();
  const { addToast } = useApp();
  const browserTodayISO = toISO(now);

  const qDate = params.get('date');
  const initialDate = qDate && qDate >= browserTodayISO ? qDate : browserTodayISO;
  const [form, setForm] = useState({
    date: initialDate, start: params.get('start') ?? '', end: params.get('end') ?? '', purpose: '', participants: '1',
  });
  const [touched, setTouched] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(null);
  const [availabilityByDate, setAvailabilityByDate] = useState({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [availabilityRequest, setAvailabilityRequest] = useState(0);
  const serverTodayISO = Object.values(availabilityByDate).find((availability) => availability.campusToday)?.campusToday;
  const todayISO = serverTodayISO ?? browserTodayISO;
  const [weekOffset, setWeekOffset] = useState(() =>
    Math.min(MAX_WEEKS, Math.max(0, Math.floor(Math.round((fromISO(initialDate) - fromISO(browserTodayISO)) / DAY_MS) / 7)))
  );

  const slotDate = form.date && form.date >= todayISO ? form.date : todayISO;
  const bookingPolicy = availabilityByDate[form.date]?.bookingPolicy
    ?? availabilityByDate[todayISO]?.bookingPolicy;
  const maxAdvanceDays = bookingPolicy?.maxAdvanceDays ?? MAX_DAYS;
  const maxDurationMinutes = bookingPolicy?.maxDurationMinutes ?? MAX_HOURS * 60;
  const retryAvailability = () => setAvailabilityRequest((request) => request + 1);
  useEffect(() => {
    if (form.date < todayISO) {
      setForm((current) => ({ ...current, date: todayISO }));
      setWeekOffset(0);
    }
  }, [todayISO, form.date]);

  useEffect(() => {
    if (!room) return undefined;
    let active = true;
    const base = addDays(fromISO(todayISO), weekOffset * 7);
    const dates = new Set(Array.from({ length: 7 }, (_, index) => toISO(addDays(base, index))));
    dates.add(slotDate);
    setAvailabilityLoading(true);
    setAvailabilityError('');
    Promise.all([...dates].map(async (date) => {
      try {
        return [date, await getAvailability(room.id, date)];
      } catch (error) {
        return [date, { error: error.message }];
      }
    })).then((entries) => {
      if (!active) return;
      const failures = entries.filter(([, value]) => value.error);
      setAvailabilityByDate((current) => {
        const next = { ...current };
        failures.forEach(([date]) => { delete next[date]; });
        return { ...next, ...Object.fromEntries(entries.filter(([, value]) => !value.error)) };
      });
      setAvailabilityError(failures[0]?.[1].error ?? '');
      if (failures.length) {
        addToast({ title: 'Availability could not be loaded', message: failures[0][1].error, tone: 'danger' });
      }
      setAvailabilityLoading(false);
    });
    return () => { active = false; };
  }, [room?.id, todayISO, weekOffset, slotDate, getAvailability, addToast, availabilityRequest]);

  const errors = useMemo(
    () => {
      if (!room) return {};
      const result = {};
      if (!form.date) result.date = 'Select a booking date.';
      else if (form.date < todayISO) result.date = 'Date cannot be in the past.';
      else if (form.date > toISO(addDays(fromISO(todayISO), maxAdvanceDays))) result.date = `Bookings open up to ${maxAdvanceDays} days ahead.`;
      if (!form.start) result.start = 'Select a start time.';
      if (!form.end) result.end = 'Select an end time.';
      const start = form.start ? minutesOf(form.start) : NaN;
      const end = form.end ? minutesOf(form.end) : NaN;
      if (form.start && form.end && end <= start) result.end = 'End time must be after start time.';
      else if (form.start && form.end && end - start > maxDurationMinutes) result.end = `Maximum ${durationLabel(maxDurationMinutes)} per booking.`;
      if (form.date && form.start && form.end && !result.date && !result.start && !result.end) {
        const data = availabilityByDate[form.date];
        if (!data) result.range = availabilityError || 'Checking live availability…';
        else if (!rangeIsAvailable(data, form.start, form.end)) result.range = data.reason || 'This time is no longer available.';
      }
      if (form.purpose.trim().length < 5) result.purpose = 'Describe the purpose (min 5 characters).';
      else if (form.purpose.trim().length > 120) result.purpose = 'Keep it under 120 characters.';
      const participants = Number(form.participants);
      if (!Number.isInteger(participants) || participants < 1) result.participants = 'Enter at least 1 participant.';
      else if (participants > room.capacity) result.participants = `Maximum capacity is ${room.capacity}.`;
      return result;
    },
    [form, room, todayISO, now, availabilityByDate, availabilityError, maxAdvanceDays, maxDurationMinutes]
  );

  if (roomsLoading) {
    return <PageTransition><Card role="status" variant="glass" className="mx-auto max-w-lg py-12 text-center">Loading room details…</Card></PageTransition>;
  }

  if (roomsError) {
    return (
      <PageTransition>
        <Card role="alert" variant="glass" className="mx-auto flex max-w-lg flex-col items-center gap-4 py-12 text-center">
          <h1 className="text-3xl">Room catalogue unavailable</h1>
          <p>{roomsError}</p>
          <Button variant="secondary" onClick={refreshRooms}>Retry</Button>
        </Card>
      </PageTransition>
    );
  }

  if (!room) {
    return (
      <PageTransition>
        <Card variant="glass" className="mx-auto max-w-lg py-12 text-center">
          <h1 className="text-3xl">Room not found</h1>
          <p className="mt-2">No room matches ID "{roomId}".</p>
          <Button to="/rooms" className="mt-6">Back to rooms</Button>
        </Card>
      </PageTransition>
    );
  }

  const setField = (k, v) => {
    setFormError('');
    setForm((f) => ({ ...f, [k]: v }));
    setTouched((t) => ({ ...t, [k]: true }));
  };

  // Click a free slot to start a booking; click the next hour to extend it.
  const pick = (date, hour) => {
    setFormError('');
    setForm((f) => {
      const extend = f.date === date && f.start && f.end
        && minutesOf(f.end) === hour * 60
        && (hour + 1) * 60 - minutesOf(f.start) <= maxDurationMinutes;
      return extend ? { ...f, end: hourLabel(hour + 1) } : { ...f, date, start: hourLabel(hour), end: hourLabel(hour + 1) };
    });
    setTouched((t) => ({ ...t, date: true, start: true, end: true }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ date: true, start: true, end: true, purpose: true, participants: true });
    setFormError('');
    if (Object.keys(errors).length) return;
    setSubmitting(true);
    const res = await createBooking({ ...form, roomId: room.id });
    setSubmitting(false);
    if (res.ok) {
      setConfirmed(res.booking);
      setForm((f) => ({ ...f, purpose: '' }));
      setTouched({});
    } else setFormError(res.error);
  };

  const todaySlots = serverDaySlots(room, todayISO, availabilityByDate[todayISO], myBookings, now);
  const todayFree = todaySlots.filter((slot) => slot.state === 'free').length;
  const slots = serverDaySlots(room, slotDate, availabilityByDate[slotDate], myBookings, now);
  const freeSlots = slots.filter((s) => s.state === 'free');

  const specs = [
    ['Room ID', room.roomId, ClipboardList],
    ['Type', typeLabel(room.type), Wrench],
    ['Building', room.building, Building2],
    ['Floor', floorLabel(room.floor), Layers],
    ['Maximum capacity', `${room.capacity} people`, Users],
    ['Floor area', room.area ? `${room.area} m²` : 'Not specified', Layers],
    ['Operating hours', availabilityByDate[slotDate]?.operatingHours
      ? `${availabilityByDate[slotDate].operatingHours.open} - ${availabilityByDate[slotDate].operatingHours.close}`
      : 'Server configured', Timer],
    ['Booking', 'Server policy', ClipboardList],
  ];

  return (
    <PageTransition>
      <Link to="/rooms" className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute transition-colors hover:text-ink">
        <ArrowLeft size={15} /> Back to rooms
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <div className="surface relative aspect-[16/8] overflow-hidden">
            <RoomImage type={room.type} className="absolute inset-0 h-full w-full" />
            <div className="absolute left-4 top-4 flex gap-2">
              {room.status !== 'available' ? (
                <Badge tone="warning" className="backdrop-blur">{room.status === 'maintenance' ? 'Under maintenance' : 'Unavailable'}</Badge>
              ) : !availabilityByDate[todayISO] ? (
                <Badge tone="warning" className="backdrop-blur">Checking availability</Badge>
              ) : (
                <Badge tone={todayFree ? 'success' : 'danger'} className="backdrop-blur">
                  {todayFree ? `${todayFree} slots free today` : 'Fully booked today'}
                </Badge>
              )}
            </div>
          </div>

          <div>
            <p className="font-display text-xs tracking-[0.16em] text-crimson">ID {room.roomId} // {typeLabel(room.type).toUpperCase()}</p>
            <h1 className="mt-2 text-3xl sm:text-4xl lg:text-5xl">{room.name}</h1>
            <p className="mt-2">{room.building}, {floorLabel(room.floor)}</p>
            <p className="mt-4 max-w-2xl">{room.description}</p>
          </div>

          <Panel title="SPECIFICATIONS" icon={ClipboardList}>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {specs.map(([k, v, Icon]) => (
                <div key={k} className="rounded-md border border-line bg-panel/60 p-3">
                  <dt className="flex items-center gap-1.5 text-xs"><Icon size={12} /> {k}</dt>
                  <dd className="mt-1 font-display text-sm text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="AVAILABLE EQUIPMENT" icon={Wrench}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {room.facilities.map((name) => {
                const info = facilityInfo(name);
                const Icon = info.icon;
                const detail = name === 'Computers' ? `${room.capacity} ${info.detail.toLowerCase()}` : info.detail;
                return (
                  <li key={name} className="flex items-start gap-3 rounded-md border border-line bg-panel/60 p-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-crimson/40 bg-crimson-soft text-crimson"><Icon size={17} /></span>
                    <span>
                      <span className="block font-display text-sm text-ink">{name}</span>
                      <span className="block text-xs">{detail}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="WEEKLY AVAILABILITY" icon={CalendarRange}>
            <WeeklyCalendar room={room} availabilityByDate={availabilityByDate} myBookings={myBookings} now={now} todayISO={todayISO}
              weekOffset={weekOffset} setWeekOffset={setWeekOffset} selection={form} onPick={pick} />
          </Panel>

          <Panel title={`AVAILABLE TIME SLOTS // ${fmtDate(slotDate).toUpperCase()}`} icon={Timer}>
            {availabilityLoading && !availabilityByDate[slotDate] ? (
              <p role="status" className="text-sm text-mute">Loading live availability…</p>
            ) : availabilityError && !availabilityByDate[slotDate] ? (
              <div role="alert" className="space-y-3 text-sm">
                <p>Availability could not be loaded: {availabilityError}</p>
                <Button variant="secondary" size="sm" onClick={retryAvailability}>Retry</Button>
              </div>
            ) : freeSlots.length ? (
              <ul className="flex flex-wrap gap-2">
                {freeSlots.map((s) => {
                  const selected = form.date === slotDate && form.start && form.end
                    && minutesOf(form.start) < (s.hour + 1) * 60 && minutesOf(form.end) > s.hour * 60;
                  return (
                    <li key={s.hour}>
                      <button type="button" onClick={() => pick(slotDate, s.hour)}
                        className={`rounded-md border px-3.5 py-2 font-display text-sm transition-colors ${
                          selected ? 'border-crimson bg-crimson/30 text-ink shadow-glow' : 'border-ok/30 bg-ok/10 text-ink hover:bg-ok/25'
                        }`}>
                        {hourLabel(s.hour)}-{hourLabel(s.hour + 1)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm">No free slots on this date. Try another day on the calendar.</p>
            )}
          </Panel>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card variant="glass" glow hud>
            <BookingForm room={room} form={form} setField={setField} errors={errors} touched={touched}
              formError={formError} submitting={submitting} user={user} todayISO={todayISO} bookingPolicy={bookingPolicy}
              operatingHours={availabilityByDate[form.date]?.operatingHours} maxDays={maxAdvanceDays} onSubmit={submit}
              loginTo={{ from: location.pathname }} />
          </Card>
        </aside>
      </div>

      <BookingConfirmModal booking={confirmed} room={room} onClose={() => setConfirmed(null)} />
    </PageTransition>
  );
}
