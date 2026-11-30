import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, QrCode, Search, Trash2 } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import IconButton from '../../components/admin/IconButton.jsx';
import Pager from '../../components/admin/Pager.jsx';
import RoomFormModal from '../../components/admin/RoomFormModal.jsx';
import RoomQRModal from '../../components/admin/RoomQRModal.jsx';
import { RoomStatusBadge } from '../../components/admin/badges.jsx';
import { SELECT_SM, TD, TH, TR } from '../../components/admin/table.js';
import { Button, ConfirmModal, Input, Select } from '../../components/ui/index.js';
import { ROOM_TYPES, floorLabel, typeLabel } from '../../data/rooms.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { upcomingClassCount } from '../../utils/roomAvailability.js';
import { useRooms } from '../../context/RoomContext.jsx';
import { adminCanCancel } from '../../utils/bookings.js';

const PAGE = 8;
const STATUS_FILTER = [
  { value: 'all', label: 'All statuses' }, { value: 'available', label: 'Available' },
  { value: 'unavailable', label: 'Unavailable' }, { value: 'maintenance', label: 'Under maintenance' },
];
const TYPE_FILTER = [{ value: 'all', label: 'All types' }, ...ROOM_TYPES];

export default function ManageRooms() {
  const { user } = useAuth();
  const { rooms, buildings, addRoom, updateRoom, deleteRoom } = useRooms();
  const { bookings, availability, now, cancelRoomBookings } = useBookings();
  const { log } = useAudit();
  const { addToast } = useApp();
  const actor = user.email;

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ open: false, mode: 'add', room: null });
  const [deleting, setDeleting] = useState(null);
  const [qrRoom, setQrRoom] = useState(null);

  const live = (roomId) => bookings.filter((b) => b.roomId === roomId && adminCanCancel(b, now)).length;

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rooms.filter((r) =>
      (status === 'all' || r.status === status) &&
      (type === 'all' || r.type === type) &&
      (!s || [r.name, r.id, r.building].some((v) => v.toLowerCase().includes(s)))
    );
  }, [rooms, q, status, type]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const filter = (setter) => (e) => { setter(e.target.value); setPage(1); };

  const changeStatus = (room, next) => {
    updateRoom(room.id, { status: next, maintenanceNote: next === 'maintenance' ? room.maintenanceNote || 'Scheduled maintenance in progress.' : '' });
    log({ type: 'room', actor, severity: next === 'available' ? 'info' : 'warning', message: `Set ${room.name} to ${next}` });
    const n = live(room.id);
    const c = upcomingClassCount(room.id, availability.academic, now);
    const classNote = c ? ` ${c} upcoming academic class${c === 1 ? '' : 'es'} keep${c === 1 ? 's' : ''} this room until an admin moves or cancels ${c === 1 ? 'it' : 'them'} in Academic Scheduling.` : '';
    addToast(next !== 'available' && (n || c)
      ? { title: `${room.name} is now ${next}`, message: `${n ? `${n} live booking${n === 1 ? ' is' : 's are'} still scheduled. Cancel them from All Bookings if needed.` : ''}${classNote}`.trim(), tone: 'warning' }
      : { title: 'Availability updated', message: `${room.name} is now ${next}.`, tone: 'success' });
  };

  const save = (data) => {
    if (form.mode === 'add') {
      const res = addRoom(data);
      if (res.ok) {
        log({ type: 'room', actor, message: `Added room ${data.name} (${data.id})` });
        addToast({ title: 'Room added', message: `${data.name} is now listed.`, tone: 'success' });
      }
      return res;
    }
    updateRoom(data.id, data);
    log({ type: 'room', actor, message: `Edited room ${data.name} (${data.id})` });
    addToast({ title: 'Room updated', message: `${data.name} was saved.`, tone: 'success' });
    return { ok: true };
  };

  const confirmDelete = () => {
    const r = deleting;
    const n = cancelRoomBookings(r.id, 'Room removed by an administrator.');
    const c = upcomingClassCount(r.id, availability.academic, now); // classes are kept; the admin must move or cancel them
    deleteRoom(r.id);
    log({ type: 'room', actor, severity: 'warning', message: `Deleted room ${r.name} (${r.id}); ${n} booking${n === 1 ? '' : 's'} cancelled` });
    addToast({ title: 'Room deleted', message: `${r.name} was removed${n ? ` and ${n} booking${n === 1 ? '' : 's'} cancelled` : ''}.${c ? ` ${c} upcoming academic class${c === 1 ? '' : 'es'} still point${c === 1 ? 's' : ''} to this room: move or cancel ${c === 1 ? 'it' : 'them'} in Academic Scheduling.` : ''}`, tone: 'warning' });
    setDeleting(null);
  };

  const openForm = (mode, room = null) => setForm({ open: true, mode, room });

  return (
    <div>
      <PageHead title="MANAGE ROOMS" subtitle="Add, edit and remove rooms, set availability and schedule maintenance.">
        <Button icon={Plus} onClick={() => openForm('add')}>ADD ROOM</Button>
      </PageHead>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Input label="Search" icon={Search} placeholder="Name, ID or building" value={q} onChange={filter(setQ)} />
        <Select label="Status" options={STATUS_FILTER} value={status} onChange={filter(setStatus)} />
        <Select label="Type" options={TYPE_FILTER} value={type} onChange={filter(setType)} />
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead>
            <tr>{['Room', 'Type', 'Location', 'Capacity', 'Status', 'Live bookings', 'Actions'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={TR}>
                <td className={TD}>
                  <Link to={`/rooms/${r.id}`} className="font-display font-semibold text-ink hover:text-crimson">{r.name}</Link>
                  <p className="text-xs">ID {r.id}{r.requiresApproval ? ' · approval required' : ''}</p>
                  {r.status === 'maintenance' && r.maintenanceNote && <p className="mt-0.5 max-w-[240px] truncate text-xs text-warn">{r.maintenanceNote}</p>}
                </td>
                <td className={TD}>{typeLabel(r.type)}</td>
                <td className={TD}>{r.building}, {floorLabel(r.floor)}</td>
                <td className={TD}>{r.capacity}</td>
                <td className={TD}>
                  <div className="flex items-center gap-2">
                    <RoomStatusBadge status={r.status} />
                    <select aria-label={`Status for ${r.name}`} value={r.status} onChange={(e) => changeStatus(r, e.target.value)} className={SELECT_SM}>
                      <option value="available">Available</option>
                      <option value="unavailable">Unavailable</option>
                      <option value="maintenance">Maintenance</option>
                    </select>
                  </div>
                </td>
                <td className={TD}>{live(r.id)}</td>
                <td className={TD}>
                  <div className="flex gap-2">
                    <IconButton icon={QrCode} label={`Door QR for ${r.name}`} onClick={() => setQrRoom(r)} />
                    <IconButton icon={Pencil} label={`Edit ${r.name}`} onClick={() => openForm('edit', r)} />
                    <IconButton icon={Trash2} label={`Delete ${r.name}`} tone="danger" onClick={() => setDeleting(r)} />
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="px-4 py-12 text-center">No rooms match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Pager page={current} total={list.length} pageSize={PAGE} onChange={setPage} /></div>

      <RoomFormModal open={form.open} mode={form.mode} room={form.room} buildings={buildings} existingIds={rooms.map((r) => r.id)}
        onSave={save} onClose={() => setForm((f) => ({ ...f, open: false }))} />

      <RoomQRModal room={qrRoom} onClose={() => setQrRoom(null)} />

      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
        title="DELETE ROOM?" confirmLabel="DELETE ROOM" cancelLabel="KEEP ROOM"
        message={deleting ? `${deleting.name} will be removed permanently. ${live(deleting.id)} live booking(s) will be cancelled.` : ''} />
    </div>
  );
}
