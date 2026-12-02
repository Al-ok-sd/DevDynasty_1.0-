import { useMemo, useState } from 'react';
import { Ban, CalendarDays, Check, DoorOpen, Search, X } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import IconButton from '../../components/admin/IconButton.jsx';
import Pager from '../../components/admin/Pager.jsx';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { BookingStatusBadge } from '../../components/admin/badges.jsx';
import useAdminActions from '../../components/admin/useAdminActions.js';
import { TD, TH, TR } from '../../components/admin/table.js';
import { Button, Input, Select } from '../../components/ui/index.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { adminCanCancel, adminCanDecide, effectiveStatus, startOf } from '../../utils/bookings.js';
import { fmtDate } from '../../utils/time.js';

const PAGE = 10;
const STATUS_OPTS = [
  { value: 'all', label: 'All statuses' }, { value: 'pending', label: 'Pending Approval' }, { value: 'approved', label: 'Approved' },
  { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'rejected', label: 'Rejected' },
];

export default function AllBookings() {
  const { bookings, now } = useBookings();
  const { rooms, roomName } = useRooms();
  const actions = useAdminActions();
  const init = { q: '', status: 'all', room: 'all', date: '' };
  const [f, setF] = useState(init);
  const [page, setPage] = useState(1);
  const [reason, setReason] = useState(null); // { kind: 'reject' | 'cancel', booking }

  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPage(1); };
  const roomOpts = [{ value: 'all', label: 'All rooms' }, ...rooms.map((r) => ({ value: r.id, label: r.name }))];

  const list = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    return bookings
      .map((b) => ({ ...b, eff: effectiveStatus(b, now) }))
      .filter((b) =>
        (f.status === 'all' || b.eff === f.status) &&
        (f.room === 'all' || b.roomId === f.room) &&
        (!f.date || b.date === f.date) &&
        (!s || [b.bookingId, b.id, b.userName, b.studentId, b.purpose, roomName(b.roomId)].some((v) => String(v ?? '').toLowerCase().includes(s)))
      )
      .sort((a, b) => startOf(b) - startOf(a));
  }, [bookings, now, f, roomName]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const dirty = JSON.stringify(f) !== JSON.stringify(init);

  const confirmReason = (note) => {
    const { kind, booking } = reason;
    return kind === 'reject' ? actions.reject(booking, note) : actions.cancel(booking, note);
  };

  return (
    <div>
      <PageHead title="ALL BOOKINGS" subtitle="Search, filter and manage every reservation on campus." />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Search" icon={Search} placeholder="ID, user, room or purpose" value={f.q} onChange={set('q')} />
        <Select label="Status" options={STATUS_OPTS} value={f.status} onChange={set('status')} />
        <Select label="Room" icon={DoorOpen} options={roomOpts} value={f.room} onChange={set('room')} />
        <Input label="Date" icon={CalendarDays} type="date" value={f.date} onChange={set('date')} />
      </div>
      {dirty && <div className="mb-4"><Button variant="ghost" size="sm" onClick={() => { setF(init); setPage(1); }}>Reset filters</Button></div>}

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead>
            <tr>{['Booking', 'Room', 'User', 'When', 'Guests', 'Status', 'Actions'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id} className={TR}>
                <td className={TD}>
                  <p className="font-display text-xs tracking-[0.12em] text-crimson">{b.bookingId || b.id}</p>
                  <p className="max-w-[200px] truncate text-xs">{b.purpose}</p>
                </td>
                <td className={TD}><span className="text-ink">{roomName(b.roomId)}</span></td>
                <td className={TD}><p className="text-ink">{b.userName}</p><p className="text-xs">{b.studentId}</p></td>
                <td className={`${TD} whitespace-nowrap`}><p className="text-ink">{fmtDate(b.date)}</p><p className="text-xs">{b.start}-{b.end}</p></td>
                <td className={TD}>{b.participants}</td>
                <td className={TD}>
                  <BookingStatusBadge status={b.eff} />
                  {b.checkedInAt && <p className="mt-1 text-xs text-ok">In room {new Date(b.checkedInAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</p>}
                </td>
                <td className={TD}>
                  <div className="flex gap-2">
                    {adminCanDecide(b, now) && (
                      <>
                        <IconButton icon={Check} label={`Approve ${b.id}`} tone="ok" onClick={() => actions.approve(b)} />
                        <IconButton icon={X} label={`Reject ${b.id}`} tone="danger" onClick={() => setReason({ kind: 'reject', booking: b })} />
                      </>
                    )}
                    {b.status === 'approved' && adminCanCancel(b, now) && (
                      <IconButton icon={Ban} label={`Cancel ${b.id}`} tone="danger" onClick={() => setReason({ kind: 'cancel', booking: b })} />
                    )}
                    {!adminCanDecide(b, now) && !(b.status === 'approved' && adminCanCancel(b, now)) && <span className="text-xs text-mute">-</span>}
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="px-4 py-12 text-center">No bookings match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Pager page={current} total={list.length} pageSize={PAGE} onChange={setPage} /></div>

      <ReasonModal
        open={!!reason}
        title={reason?.kind === 'reject' ? 'REJECT REQUEST?' : 'CANCEL BOOKING?'}
        confirmLabel={reason?.kind === 'reject' ? 'REJECT' : 'CANCEL BOOKING'}
        message={reason ? `${reason.booking.bookingId || reason.booking.id} (${roomName(reason.booking.roomId)}) for ${reason.booking.userName}. The reason is shown to the user.` : ''}
        onClose={() => setReason(null)}
        onConfirm={confirmReason}
      />
    </div>
  );
}
