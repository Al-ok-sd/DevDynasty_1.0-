import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, Clock, Info } from 'lucide-react';
import QRScanner from '../../components/qr/QRScanner.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import { Badge, Button, SectionHeading } from '../../components/ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { checkInState } from '../../utils/checkin.js';
import { startOf } from '../../utils/bookings.js';
import { fmtDate } from '../../utils/time.js';

export default function QRAccess() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { myBookings, now } = useBookings();
  const { getRoom } = useRooms();

  const [scanError, setScanError] = useState('');

  const focusId = params.get('booking');
  const upcoming = useMemo(
    () => myBookings.filter((b) => b.eff === 'approved' || b.eff === 'pending').sort((a, b) => startOf(a) - startOf(b)).slice(0, 6),
    [myBookings]
  );

  const onScan = (text) => {
    try {
      const url = new URL(text);
      const roomToken = url.searchParams.get('roomToken');
      if (roomToken && url.pathname.replace(/\/+$/, '').endsWith('/check-in')) {
        navigate(`/check-in?roomToken=${encodeURIComponent(roomToken)}`);
        return;
      }
    } catch {
      // The scanner may read arbitrary QR contents; only backend-issued URLs are accepted.
    }
    setScanError('This is not a valid Sentinel door QR code.');
  };

  return (
    <div className="space-y-6">
      <SectionHeading as="h1" title="ROOM CHECK-IN" subtitle="Scan the QR code on the room door to confirm you have arrived."
        className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />

      <p className="flex items-start gap-2 rounded-md border border-warn/30 bg-warn/10 p-3 text-sm text-ink">
        <Info size={16} className="mt-0.5 shrink-0 text-warn" />
        The server decides the eligible check-in window from your booking. If you miss it, the booking may be marked as a no-show and the room released.
      </p>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="SCAN DOOR QR" icon={Camera}>
          <QRScanner onResult={onScan} />
          {scanError && <p role="alert" className="mt-4 rounded-md border border-crimson/50 bg-crimson/10 p-3 text-center text-sm text-ink">{scanError}</p>}
        </Panel>

        <div className="space-y-6">
          <Panel title="YOUR BOOKINGS" icon={Clock}>
            {upcoming.length ? (
              <ul className="space-y-3">
                {upcoming.map((b) => {
                  const room = getRoom(b.roomId);
                  const s = checkInState(b, now);
                  return (
                    <li key={b.id} className={`rounded-md border p-3 ${(b.bookingId || b.id) === focusId ? 'border-crimson bg-crimson-soft shadow-glow' : 'border-line bg-panel/60'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-display text-xs tracking-[0.12em] text-crimson">{b.bookingId || b.id}</p>
                          <p className="truncate text-sm text-ink">{room?.name ?? b.roomId}</p>
                          <p className="text-xs">{fmtDate(b.date)}, {b.start}-{b.end}</p>
                        </div>
                        <Badge tone={s.tone}>{s.label}</Badge>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="py-6 text-center">
                <p className="text-sm">No upcoming bookings to check in to.</p>
                <Button to="/rooms" size="sm" className="mt-4">Book a room</Button>
              </div>
            )}
          </Panel>

          <Panel title="HOW CHECK-IN WORKS" icon={Clock}>
            <p className="text-sm">Scan the permanent QR code installed at the room door. Sentinel verifies your signed-in account, room, booking, and the check-in time window with the server.</p>
            <p className="mt-3 text-xs">If a door QR is damaged or unavailable, contact an administrator. A room code alone cannot authorize check-in.</p>
          </Panel>
        </div>
      </div>

    </div>
  );
}
