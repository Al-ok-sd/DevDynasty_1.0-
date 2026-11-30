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
import { Button, ConfirmModal, Input, Modal, Select } from '../../components/ui/index.js';
import { ROOM_TYPES, floorLabel, typeLabel } from '../../data/rooms.js';
import { useApp } from '../../context/AppContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { adminCanCancel } from '../../utils/bookings.js';
import { getAffectedBookings, updateMaintenance } from '../../api/admin.js';

const PAGE = 8;
const STATUS_FILTER = [
  { value: 'all', label: 'All statuses' }, { value: 'available', label: 'Available' },
  { value: 'unavailable', label: 'Unavailable' }, { value: 'maintenance', label: 'Under maintenance' },
];
const TYPE_FILTER = [{ value: 'all', label: 'All types' }, ...ROOM_TYPES];

export default function ManageRooms() {
  const { rooms, buildings, addRoom, updateRoom, deleteRoom, refreshRooms } = useRooms();
  const { bookings, now } = useBookings();
  const { addToast } = useApp();

  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ open: false, mode: 'add', room: null });
  const [deleting, setDeleting] = useState(null);
  const [qrRoom, setQrRoom] = useState(null);
  const [maintenancePlan, setMaintenancePlan] = useState(null);
  const [maintenanceBusy, setMaintenanceBusy] = useState(false);

  const live = (roomId) => bookings.filter((b) => b.roomId === roomId && adminCanCancel(b, now)).length;

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rooms.filter((r) =>
      (status === 'all' || r.status === status) &&
      (type === 'all' || r.type === type) &&
      (!s || [r.name, r.roomId, r.building].some((v) => v.toLowerCase().includes(s)))
    );
  }, [rooms, q, status, type]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const filter = (setter) => (e) => { setter(e.target.value); setPage(1); };

  const applyMaintenance = async (room, bookingAction) => {
    setMaintenanceBusy(true);
    try {
      const result = await updateMaintenance(room.id, {
        status: 'maintenance',
        reason: room.maintenanceNote || 'Scheduled maintenance by an administrator.',
        ...(bookingAction && { bookingAction }),
      });
      await refreshRooms();
      addToast({ title: 'Maintenance scheduled', message: result.message, tone: 'warning' });
      setMaintenancePlan(null);
    } catch (error) {
      addToast({ title: 'Could not schedule maintenance', message: error.message, tone: 'danger' });
    } finally {
      setMaintenanceBusy(false);
    }
  };

  const changeStatus = async (room, next) => {
    if (room.status === next) return;
    if (next === 'maintenance') {
      try {
        const result = await getAffectedBookings(room.id, { page: 1, limit: 1 });
        if (result.summary.total > 0) setMaintenancePlan({ room, count: result.summary.total });
        else await applyMaintenance(room);
      } catch (error) {
        addToast({ title: 'Could not check room bookings', message: error.message, tone: 'danger' });
      }
      return;
    }

    if (room.status === 'maintenance' && next === 'available') {
      try {
        const result = await updateMaintenance(room.id, { status: 'available' });
        await refreshRooms();
        addToast({ title: 'Room restored', message: result.message, tone: 'success' });
      } catch (error) {
        addToast({ title: 'Availability update failed', message: error.message, tone: 'danger' });
      }
      return;
    }

    const result = await updateRoom(room.id, { status: next });
    if (!result.ok) {
      addToast({ title: 'Availability update failed', message: result.error, tone: 'danger' });
      return;
    }
    addToast({ title: 'Availability updated', message: `${room.name} is now ${next}.`, tone: 'success' });
  };

  const save = async (data) => {
    if (form.mode === 'add') {
      const res = await addRoom(data);
      if (res.ok) {
        addToast({ title: 'Room added', message: `${data.name} is now listed.`, tone: 'success' });
      }
      return res;
    }
    const res = await updateRoom(form.room.id, data);
    if (!res.ok) return res;
    addToast({ title: 'Room updated', message: `${data.name} was saved.`, tone: 'success' });
    return { ok: true };
  };

  const confirmDelete = async () => {
    const r = deleting;
    const result = await deleteRoom(r.id);
    if (!result.ok) {
      addToast({ title: 'Room could not be deleted', message: result.error, tone: 'danger' });
      return;
    }
    addToast({
      title: result.action === 'deactivated' ? 'Room deactivated' : 'Room deleted',
      message: result.action === 'deactivated'
        ? `${r.name} has booking history and was retained as inactive.`
        : `${r.name} was permanently removed.`,
      tone: 'warning',
    });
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
                  <p className="text-xs">ID {r.roomId}{r.requiresApproval ? ' · approval required' : ''}</p>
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

      <RoomFormModal open={form.open} mode={form.mode} room={form.room} buildings={buildings} existingIds={rooms.map((r) => r.roomId)}
        onSave={save} onClose={() => setForm((f) => ({ ...f, open: false }))} />

      <RoomQRModal room={qrRoom} onClose={() => setQrRoom(null)} />

      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} onConfirm={confirmDelete}
        title="DELETE ROOM?" confirmLabel="DELETE ROOM" cancelLabel="KEEP ROOM"
        message={deleting ? `${deleting.name} will be removed if it has no booking history or active bookings. Existing bookings are never silently cancelled.` : ''} />

      <Modal open={!!maintenancePlan} onClose={() => !maintenanceBusy && setMaintenancePlan(null)} label="Choose maintenance booking action">
        {maintenancePlan && (
          <div>
            <h2 className="text-xl sm:text-2xl">SCHEDULE MAINTENANCE?</h2>
            <p className="mt-2 text-sm">{maintenancePlan.count} upcoming booking(s) use {maintenancePlan.room.name}. Choose what happens to them before maintenance starts.</p>
            <div className="mt-6 flex flex-col gap-3">
              <Button disabled={maintenanceBusy} onClick={() => applyMaintenance(maintenancePlan.room, 'cancel')}>
                {maintenanceBusy ? 'UPDATING...' : 'CANCEL BOOKINGS & NOTIFY OWNERS'}
              </Button>
              <Button variant="secondary" disabled={maintenanceBusy} onClick={() => applyMaintenance(maintenancePlan.room, 'keep')}>
                KEEP BOOKINGS FOR REVIEW
              </Button>
              <Button variant="ghost" disabled={maintenanceBusy} onClick={() => setMaintenancePlan(null)}>DO NOT SCHEDULE</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
