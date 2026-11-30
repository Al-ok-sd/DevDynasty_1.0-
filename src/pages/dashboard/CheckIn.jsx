import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, DoorOpen, Info, Layers, ShieldCheck, ShieldX } from 'lucide-react';
import Spinner from '../../components/auth/Spinner.jsx';
import FormAlert from '../../components/auth/FormAlert.jsx';
import { Button, Card } from '../../components/ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { floorLabel } from '../../data/rooms.js';
import { fmtDate } from '../../utils/time.js';

const fade = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -10 }, transition: { duration: 0.2 } };

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="font-display tabular-nums text-ink">{now.toLocaleTimeString('en-GB', { hour12: false })}</span>;
}

export default function CheckIn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [roomToken] = useState(() => params.get('roomToken') || '');
  const { identifyRoom, getEligibleBooking, checkIn } = useBookings();
  const [room, setRoom] = useState(null);
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (roomToken) navigate('/check-in', { replace: true });
  }, [navigate, roomToken]);

  useEffect(() => {
    let active = true;
    setRoom(null);
    setBooking(null);
    setError('');
    setResult(null);

    if (!roomToken) {
      setError('This door QR is missing its room identity. Scan the QR code on the door again.');
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    const load = async () => {
      const identified = await identifyRoom(roomToken);
      if (!active) return;
      if (!identified.ok) {
        setError(identified.error);
        setLoading(false);
        return;
      }

      setRoom(identified.room);
      const eligible = await getEligibleBooking(roomToken);
      if (!active) return;
      if (!eligible.ok) {
        setError(eligible.error);
      } else {
        setBooking(eligible.booking);
      }
      setLoading(false);
    };
    load();
    return () => { active = false; };
  }, [roomToken, identifyRoom, getEligibleBooking]);

  const submit = async () => {
    if (!booking) return;
    setBusy(true);
    const response = await checkIn({ roomToken, bookingId: booking.bookingId });
    setBusy(false);
    setResult(response);
  };

  if (loading) {
    return <Card variant="glass" className="mx-auto max-w-lg py-12 text-center"><Spinner /><p className="mt-4 text-sm">VERIFYING ROOM QR...</p></Card>;
  }

  if (!room) {
    return (
      <Card variant="glass" hud className="mx-auto max-w-lg py-12 text-center">
        <ShieldX size={46} className="mx-auto text-crimson" />
        <h1 className="mt-4 text-3xl">INVALID DOOR QR</h1>
        <div className="mx-auto mt-3 max-w-md"><FormAlert>{error}</FormAlert></div>
        <Button to="/dashboard/qr" className="mt-6">Back to check-in</Button>
      </Card>
    );
  }

  const bookingDate = booking?.date ? new Date(`${booking.date}T00:00:00`) : null;
  const formatWindowTime = (timestamp) => new Intl.DateTimeFormat('en-GB', {
    timeZone: booking?.checkInWindow?.timezone || 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Card variant="glass" hud glow>
        <p className="hud-label">DOOR QR VERIFIED</p>
        <h1 className="mt-2 text-3xl sm:text-4xl">{room.name}</h1>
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
              <div className="space-y-5">
                <h2 className="font-display text-sm tracking-[0.16em] text-ink">CONFIRM YOUR CHECK-IN</h2>
                {booking ? (
                  <>
                    <p className="text-sm">We found your eligible booking. Confirm only if you are physically at this room.</p>
                    <div className="rounded-md border border-line bg-panel/60 p-4 text-sm">
                      <p className="font-display text-xs tracking-[0.12em] text-crimson">{booking.bookingId}</p>
                      <p className="mt-1 text-ink">{bookingDate ? fmtDate(bookingDate) : booking.date}, {booking.startTime}-{booking.endTime}</p>
                      <p className="mt-1 text-xs">{booking.purpose}</p>
                      <p className="mt-2 text-xs">Check-in window: {formatWindowTime(booking.checkInWindow.opensAt)}–{formatWindowTime(booking.checkInWindow.closesAt)} ({booking.checkInWindow.timezone})</p>
                    </div>
                    <Button type="button" size="lg" className="w-full" disabled={busy} icon={busy ? Spinner : DoorOpen} onClick={submit}>
                      {busy ? 'VERIFYING CHECK-IN...' : 'CONFIRM I AM IN THE ROOM'}
                    </Button>
                  </>
                ) : (
                  <>
                    <FormAlert>{error || 'No eligible booking was found for this room.'}</FormAlert>
                    <Button to="/dashboard/bookings" className="w-full">MY BOOKINGS</Button>
                  </>
                )}
                <p className="flex items-start gap-2 rounded-md border border-line bg-panel/60 p-3 text-xs">
                  <Info size={15} className="mt-0.5 shrink-0 text-mute" />
                  <span>
                    Your check-in window is enforced by the server. Find your reservations in{' '}
                    <Link to="/dashboard/bookings" className="text-crimson hover:underline">My Bookings</Link>.
                  </span>
                </p>
              </div>
            </Card>
          </motion.div>
        ) : result.ok ? (
          <motion.div key="ok" {...fade}>
            <Card variant="glass" glow className="text-center" role="status">
              <ShieldCheck size={58} className="mx-auto text-ok drop-shadow-[0_0_14px_rgba(57,217,138,0.7)]" />
              <p className="mt-4 font-display text-2xl font-bold tracking-[0.16em] text-ok sm:text-3xl">CHECK-IN CONFIRMED</p>
              <p className="mt-2 text-sm">You are now checked in to <span className="text-ink">{room.name}</span>.</p>
              <dl className="mx-auto mt-5 max-w-sm divide-y divide-white/5 rounded-md border border-line bg-panel/60 px-4 text-sm">
                {[['Booking ID', booking.bookingId], ['Date', bookingDate ? fmtDate(bookingDate) : booking.date], ['Booked time', `${booking.startTime} - ${booking.endTime}`]].map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4 py-2.5"><dt>{key}</dt><dd className="text-ink">{value}</dd></div>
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
              <div className="mx-auto mt-4 max-w-md"><FormAlert>{result.error}</FormAlert></div>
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
