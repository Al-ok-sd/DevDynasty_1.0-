import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarClock, Check, ClipboardCheck, Users, X } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { RoleBadge } from '../../components/admin/badges.jsx';
import useAdminActions from '../../components/admin/useAdminActions.js';
import { Badge, Button, Card } from '../../components/ui/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { checkRoomAvailability } from '../../utils/roomAvailability.js';
import { toMin } from '../../utils/academic.js';
import { effectiveStatus, startOf, timeAgo } from '../../utils/bookings.js';
import { startsIn } from '../../utils/format.js';
import { fmtDate } from '../../utils/time.js';

export default function Approvals() {
  const { directory } = useAuth();
  const { bookings, availability, now } = useBookings();
  const { getRoom } = useRooms();
  const actions = useAdminActions();
  const [rejecting, setRejecting] = useState(null);

  const pending = useMemo(
    () => bookings.filter((b) => effectiveStatus(b, now) === 'pending').sort((a, b) => startOf(a) - startOf(b)),
    [bookings, now]
  );

  return (
    <div>
      <PageHead title="APPROVAL REQUESTS" subtitle="Review pending reservations. Approved users get their QR pass immediately.">
        <Badge tone={pending.length ? 'warning' : 'success'}>{pending.length} pending</Badge>
      </PageHead>

      {pending.length ? (
        <div className="grid gap-5 lg:grid-cols-2">
          {pending.map((b, i) => {
            const room = getRoom(b.roomId);
            // Same availability check the approve action runs: shows right away if a class, booking or maintenance now blocks it.
            const check = room ? checkRoomAvailability({ room, date: b.date, startMin: toMin(b.start), endMin: toMin(b.end) }, availability, { ignoreBookingId: b.id }) : null;
            const blocked = check && !check.available ? check : null;
            const role = directory.find((u) => u.id === b.userId)?.role ?? 'student';
            return (
              <motion.div key={b.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.05 }}>
                <Card variant="glass" hud className="h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-xs tracking-[0.14em] text-crimson">{b.id}</span>
                    <span className="text-xs">Requested {timeAgo(b.createdAt, now)}</span>
                  </div>
                  <h3 className="mt-2 text-lg text-ink">{room?.name ?? `${b.roomId} (removed)`}</h3>
                  <p className="text-xs">{room ? `${room.building}, capacity ${room.capacity}` : ''}</p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-ink">{b.userName}</span><RoleBadge role={role} />
                    <span className="text-xs">{b.studentId}</span>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="hud-label flex items-center gap-1.5"><CalendarClock size={12} /> When</dt><dd className="mt-1 text-ink">{fmtDate(b.date)}, {b.start}-{b.end}</dd><dd className="text-xs">Starts in {startsIn(startOf(b)).toLowerCase()}</dd></div>
                    <div><dt className="hud-label flex items-center gap-1.5"><Users size={12} /> Participants</dt><dd className="mt-1 text-ink">{b.participants}{room ? ` of ${room.capacity}` : ''}</dd></div>
                  </dl>
                  <p className="mt-4 rounded-md border border-line bg-panel/60 p-3 text-sm text-ink">{b.purpose}</p>
                  {blocked ? (
                    <p role="alert" className="mt-3 rounded-md border border-crimson/50 bg-crimson/10 p-2.5 text-xs text-ink">Cannot be approved: {blocked.message} Reject the request or ask the user to rebook.</p>
                  ) : room && room.status !== 'available' && <p className="mt-3 text-xs text-warn">Heads up: this room is currently {room.status}.</p>}

                  <div className="mt-5 flex gap-3">
                    <Button className="flex-1" icon={Check} disabled={!!blocked} onClick={() => actions.approve(b)}>APPROVE</Button>
                    <Button className="flex-1" variant="secondary" icon={X} onClick={() => setRejecting(b)}>REJECT</Button>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <Card variant="glass" className="flex flex-col items-center py-16 text-center">
          <ClipboardCheck size={38} className="text-ok" />
          <h3 className="mt-4 text-ink">All clear</h3>
          <p className="mt-1 text-sm">There are no requests waiting for approval.</p>
        </Card>
      )}

      <ReasonModal open={!!rejecting} title="REJECT REQUEST?" confirmLabel="REJECT"
        message={rejecting ? `${rejecting.id} from ${rejecting.userName} will be rejected. The reason is shown to the user.` : ''}
        onClose={() => setRejecting(null)}
        onConfirm={(note) => { actions.reject(rejecting, note); setRejecting(null); }} />
    </div>
  );
}
