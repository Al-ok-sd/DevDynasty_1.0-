import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Camera, Clock, DoorOpen, Info, ScanLine, Ticket } from 'lucide-react';
import QRScanner from '../../components/qr/QRScanner.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import { Badge, Button, Card, Input, SectionHeading, Select } from '../../components/ui/index.js';
import { useAudit } from '../../context/AuditContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { checkInState, parseRoomQr, roomQrUrl } from '../../utils/checkin.js';
import { startOf } from '../../utils/bookings.js';
import { CHECKIN_GRACE_MIN, fmtDate } from '../../utils/time.js';

export default function QRAccess() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { log } = useAudit();
  const { rooms, getRoom } = useRooms();
  const { myBookings, now } = useBookings();

  const [scanError, setScanError] = useState('');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [demoRoom, setDemoRoom] = useState(() => {
    const focus = myBookings.find((b) => b.id === params.get('booking'));
    return focus?.roomId ?? rooms[0]?.id ?? '';
  });

  const focusId = params.get('booking');
  const upcoming = useMemo(
    () => myBookings.filter((b) => b.eff === 'approved' || b.eff === 'pending').sort((a, b) => startOf(a) - startOf(b)).slice(0, 6),
    [myBookings]
  );

  const open = (roomId) => navigate(`/checkin/${roomId}`);

  const onScan = (text) => {
    const id = parseRoomQr(text);
    if (id && getRoom(id)) return open(id);
    setScanError('That is not a valid CampusSpace room QR code.');
    log({ type: 'qr', tag: 'qr', severity: 'warning', actor: user.email, message: 'Check-in denied: unrecognised QR code scanned' });
  };

  const submitCode = (e) => {
    e.preventDefault();
    const id = code.trim().toUpperCase();
    if (!id) return setCodeError('Enter the room code printed under the QR.');
    if (!getRoom(id)) return setCodeError('No room has this code.');
    open(id);
  };

  return (
    <div className="space-y-6">
      <SectionHeading as="h1" title="ROOM CHECK-IN" subtitle="Scan the QR code on the room door to confirm you have arrived."
        className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />

      <p className="flex items-start gap-2 rounded-md border border-warn/30 bg-warn/10 p-3 text-sm text-ink">
        <Info size={16} className="mt-0.5 shrink-0 text-warn" />
        Check-in opens {CHECKIN_GRACE_MIN} minutes before your start time and closes {CHECKIN_GRACE_MIN} minutes after it.
        If you have not checked in by then, the booking is cancelled automatically and the room is released.
      </p>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="SCAN WITH CAMERA" icon={Camera}>
          <QRScanner onResult={onScan} />
          {scanError && <p role="alert" className="mt-4 rounded-md border border-crimson/50 bg-crimson/10 p-3 text-center text-sm text-ink">{scanError}</p>}

          <form onSubmit={submitCode} noValidate className="mt-6 border-t border-white/5 pt-5">
            <p className="mb-3 text-xs">QR damaged or camera not working? Type the room code printed under the QR.</p>
            <div className="flex gap-3">
              <Input className="flex-1" aria-label="Room code" icon={Ticket} placeholder="e.g. SR-301" value={code}
                onChange={(e) => { setCode(e.target.value.toUpperCase()); setCodeError(''); }} error={codeError} />
              <Button type="submit" variant="secondary">OPEN</Button>
            </div>
          </form>
        </Panel>

        <div className="space-y-6">
          <Panel title="YOUR BOOKINGS" icon={Clock}>
            {upcoming.length ? (
              <ul className="space-y-3">
                {upcoming.map((b) => {
                  const room = getRoom(b.roomId);
                  const s = checkInState(b, now);
                  return (
                    <li key={b.id} className={`rounded-md border p-3 ${b.id === focusId ? 'border-crimson bg-crimson-soft shadow-glow' : 'border-line bg-panel/60'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-display text-xs tracking-[0.12em] text-crimson">{b.id}</p>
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

          <Panel title="DEMO DOOR" icon={DoorOpen}>
            <p className="mb-4 text-xs">
              No physical door here? Pick a room to show its door QR on screen, then scan it with another device or tap Simulate scan.
              Admins can print real door QR codes from Manage Rooms.
            </p>
            <Select label="Room" options={rooms.map((r) => ({ value: r.id, label: `${r.name} (${r.id})` }))} value={demoRoom} onChange={(e) => setDemoRoom(e.target.value)} />
            {demoRoom && (
              <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                <div className="rounded-md bg-[#F5F5F5] p-3 shadow-glow">
                  <QRCodeSVG value={roomQrUrl(demoRoom)} size={140} level="M" fgColor="#08090C" bgColor="#F5F5F5" />
                </div>
                <div className="min-w-0 text-center sm:text-left">
                  <p className="font-display text-xs tracking-[0.14em] text-mute">DOOR QR // ROOM {demoRoom}</p>
                  <p className="mt-1 break-all text-xs">{roomQrUrl(demoRoom)}</p>
                  <Button className="mt-3" icon={ScanLine} onClick={() => open(demoRoom)}>SIMULATE SCAN</Button>
                </div>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <Card variant="glass" className="!p-4 text-xs">
        Simulation only. Check-in is verified in your browser against mock booking data and does not unlock any real door.
      </Card>
    </div>
  );
}
