import { BadgeCheck, CalendarDays, CheckCircle2, Clock, FileText, Hourglass, LogIn, ShieldAlert, Users, Wrench } from 'lucide-react';
import { Badge, Button, Input, Select } from '../ui/index.js';
import Spinner from '../auth/Spinner.jsx';
import FormAlert from '../auth/FormAlert.jsx';
import { CLOSE_HOUR, OPEN_HOUR, MAX_DAYS, addDays, fromISO, minuteLabel, minutesOf, toISO } from '../../utils/time.js';

export default function BookingForm({ room, form, setField, errors, touched, formError, submitting, user, todayISO, bookingPolicy, operatingHours, maxDays = MAX_DAYS, onSubmit, loginTo }) {
  const show = (k) => (touched[k] ? errors[k] : undefined);
  const complete = !errors.date && !errors.start && !errors.end;
  const offline = room.status !== 'available';
  const isAdmin = user?.role === 'admin';
  const step = bookingPolicy?.slotMinutes ?? 30;
  const open = minutesOf(operatingHours?.open ?? `${String(OPEN_HOUR).padStart(2, '0')}:00`);
  const close = minutesOf(operatingHours?.close ?? `${String(CLOSE_HOUR).padStart(2, '0')}:00`);
  const options = (start, end) => {
    const values = [];
    for (let minute = start; minute <= end; minute += step) {
      values.push({ value: minuteLabel(minute), label: minuteLabel(minute) });
    }
    return [{ value: '', label: 'Select' }, ...values];
  };
  const startOptions = options(open, close - step);
  const endOptions = options(open + step, close);

  let banner;
  if (offline) {
    banner = (
      <div role="status" className="flex items-start gap-2 rounded-md border border-warn/40 bg-warn/10 p-3 text-sm text-ink">
        <Wrench size={17} className="mt-0.5 shrink-0 text-warn" />
        <span>
          {room.status === 'maintenance' ? 'This room is under maintenance and cannot be booked.' : 'This room is currently unavailable for booking.'}
          {room.maintenanceNote && room.status === 'maintenance' ? ` ${room.maintenanceNote}` : ''}
        </span>
      </div>
    );
  } else if (!form.start || !form.end) {
    banner = <p className="rounded-md border border-dashed border-line p-3 text-xs">Pick a slot on the calendar, or choose a date and times below.</p>;
  } else if (complete && errors.range) {
    banner = (
      <div role="status" className="flex items-start gap-2 rounded-md border border-crimson/50 bg-crimson/10 p-3 text-sm text-ink">
        <ShieldAlert size={17} className="mt-0.5 shrink-0 text-crimson" /> {errors.range}
      </div>
    );
  } else if (complete) {
    banner = (
      <div role="status" className="flex items-center gap-2 rounded-md border border-ok/40 bg-ok/10 p-3 text-sm text-ink">
        <CheckCircle2 size={17} className="shrink-0 text-ok" /> SLOT AVAILABLE
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-sm tracking-[0.16em] text-ink">BOOK THIS ROOM</h2>
        {room.requiresApproval ? (
          <Badge tone="warning" icon={Hourglass}>Approval required</Badge>
        ) : (
          <Badge tone="success" icon={BadgeCheck}>Instant confirmation</Badge>
        )}
      </div>

      <Input label="Booking date" icon={CalendarDays} type="date" min={todayISO} max={toISO(addDays(fromISO(todayISO), maxDays))}
        value={form.date} onChange={(e) => setField('date', e.target.value)} error={show('date')} />

      <div className="grid grid-cols-2 gap-4">
        <Select label="Start time" icon={Clock} options={startOptions} value={form.start} onChange={(e) => setField('start', e.target.value)} error={show('start')} />
        <Select label="End time" icon={Clock} options={endOptions} value={form.end} onChange={(e) => setField('end', e.target.value)} error={show('end')} />
      </div>

      {banner}

      <Input label="Purpose" icon={FileText} placeholder="e.g. Group project meeting" maxLength={120}
        value={form.purpose} onChange={(e) => setField('purpose', e.target.value)} error={show('purpose')} />

      <Input label={`Participants (max ${room.capacity})`} icon={Users} type="number" min={1} max={room.capacity}
        value={form.participants} onChange={(e) => setField('participants', e.target.value)} error={show('participants')} />

      <FormAlert>{formError}</FormAlert>

      {isAdmin ? (
        <div className="space-y-3">
          <Button to="/admin/rooms" size="lg" className="w-full">MANAGE THIS ROOM</Button>
          <p className="text-center text-xs">Administrator accounts manage rooms and cannot create reservations.</p>
        </div>
      ) : user ? (
        <Button type="submit" size="lg" className="w-full" disabled={submitting || offline} icon={submitting ? Spinner : undefined}>
          {submitting ? 'PROCESSING...' : 'CONFIRM RESERVATION'}
        </Button>
      ) : (
        <div className="space-y-3">
          <Button to="/login" state={loginTo} size="lg" icon={LogIn} className="w-full">LOGIN TO RESERVE</Button>
          <p className="text-center text-xs">Sign in with your verified account to request a room.</p>
        </div>
      )}
    </form>
  );
}
