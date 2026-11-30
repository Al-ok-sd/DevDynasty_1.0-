import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, DoorOpen, Info, Layers, ShieldCheck, ShieldX, Ticket } from 'lucide-react';
import Spinner from '../../components/auth/Spinner.jsx';
import FormAlert from '../../components/auth/FormAlert.jsx';
import { Button, Card, Input } from '../../components/ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { floorLabel } from '../../data/rooms.js';
import { hhmm } from '../../utils/checkin.js';
import { endOf } from '../../utils/bookings.js';
import { CHECKIN_GRACE_MIN, fmtDate } from '../../utils/time.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fade = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 }, transition: { duration: 0.2 } };

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="font-display tabular-nums text-ink">{now.toLocaleTimeString('en-GB', { hour12: false })}</span>;
}

export default function CheckIn() {
  const { roomId } = useParams();
  const { getRoom } = useRooms();
  const { checkIn } = useBookings();
  const room = getRoom(roomId.toUpperCase());

  const [bookingId, setBookingId] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  if (!room) {
    return (
      <Card variant="glass" hud className="mx-auto max-w-lg py-12 text-center">
        <ShieldX size={46} className="mx-auto text-crimson" />
        <h1 className="mt-4 text-3xl">INVALID QR CODE</h1>
        <p className="mt-2 text-sm">This code does not match any CampusSpace room ("{roomId}"). Try scanning the QR on the door again.</p>
        <Button to="/dashboard/qr" className="mt-6">Back to check-in</Button>
      </Card>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!/^BK-\d{4,}$/i.test(bookingId.trim())) return setFieldError('Enter your booking ID, for example BK-1014.');
    setFieldError('');
    setBusy(true);
    await sleep(800);
    const res = checkIn({ roomId: room.id, bookingId });
    setBusy(false);
    setResult(res);
  };

  const b = result?.booking;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Card variant="glass" hud glow>
        <p className="hud-label">DOOR QR SCANNED</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">{room.name}</h1>
        <p className="mt-1 font-display text-xs tracking-[0.16em] text-crimson">ID {room.id}</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5"><Building2 size={14} /> {room.building}</span>
          <span className="flex items-center gap-1.5"><Layers size={14} /> {floorLabel(room.floor)}</span>
          <span className="ml-auto">Time now <Clock /></span>
        </div>
      </Card>

      <AnimatePresence mode="wait">
        {!result ? (
          <motion.div key="form" {...fade}>
            <Card variant="glass">
              <form onSubmit={submit} noValidate className="space-y-5">
                <h2 className="font-display text-sm tracking-[0.16em] text-ink">CONFIRM YOU ARE IN THE ROOM</h2>
                <p className="text-sm">Enter the ID of the booking you requested for this room. We check it against your reservation and the time window.</p>
                <Input label="Booking ID" icon={Ticket} placeholder="e.g. BK-1014" autoComplete="off" autoCapitalize="characters"
                  value={bookingId} onChange={(e) => { setBookingId(e.target.value.toUpperCase()); setFieldError(''); }} error={fieldError} />
                <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? Spinner : DoorOpen}>
                  {busy ? 'VERIFYING BOOKING...' : 'CONFIRM I AM IN THE ROOM'}
                </Button>
                <p className="flex items-start gap-2 rounded-md border border-line bg-panel/60 p-3 text-xs">
                  <Info size={15} className="mt-0.5 shrink-0 text-mute" />
                  <span>
                    Check-in opens {CHECKIN_GRACE_MIN} minutes before your start time and closes {CHECKIN_GRACE_MIN} minutes after it.
                    After that your booking is cancelled automatically and the room is released. Find your ID in{' '}
                    <Link to="/dashboard/bookings" className="text-crimson hover:underline">My Bookings</Link>.
                  </span>
                </p>
              </form>
            </Card>
          </motion.div>
        ) : result.ok ? (
          <motion.div key="ok" {...fade}>
            <Card variant="glass" glow className="text-center" role="status">
              <ShieldCheck size={58} className="mx-auto text-ok drop-shadow-[0_0_14px_rgba(57,217,138,0.7)]" />
              <p className="mt-4 font-display text-2xl font-bold tracking-[0.16em] text-ok sm:text-3xl">
                {result.already ? 'ALREADY CHECKED IN' : 'CHECK-IN CONFIRMED'}
              </p>
              <p className="mt-2 text-sm">You are now in <span className="text-ink">{room.name}</span>.</p>
              <dl className="mx-auto mt-5 max-w-sm divide-y divide-white/5 rounded-md border border-line bg-panel/60 px-4 text-sm">
                {[['Booking ID', b.id], ['Date', fmtDate(b.date)], ['Booked time', `${b.start} - ${b.end}`], ['Session ends', hhmm(endOf(b))]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2.5"><dt>{k}</dt><dd className="text-ink">{v}</dd></div>
                ))}
              </dl>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Button to="/dashboard/bookings">MY BOOKINGS</Button>
                <Button to="/dashboard" variant="secondary">DASHBOARD</Button>
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div key="denied" {...fade}>
            <Card variant="glass" className="text-center" role="alert">
              <ShieldX size={58} className="mx-auto text-crimson drop-shadow-[0_0_14px_rgba(230,57,70,0.8)]" />
              <p className="mt-4 font-display text-2xl font-bold tracking-[0.16em] text-crimson sm:text-3xl">CHECK-IN DENIED</p>
              <div className="mx-auto mt-4 max-w-md"><FormAlert>{result.message}</FormAlert></div>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Button onClick={() => setResult(null)}>TRY AGAIN</Button>
                <Button to="/dashboard/bookings" variant="secondary">MY BOOKINGS</Button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
