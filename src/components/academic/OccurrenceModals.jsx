import { useMemo, useState } from 'react';
import ConflictList from './ConflictList.jsx';
import ReasonDialog from './ReasonDialog.jsx';
import { HistoryList } from './ScheduleDetailModal.jsx';
import { OccStatusBadge } from './badges.jsx';
import FormAlert from '../auth/FormAlert.jsx';
import { Button, Input, Modal, Select, Textarea } from '../ui/index.js';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { range12 } from '../../utils/academic.js';
import { fmtDate } from '../../utils/time.js';

const Summary = ({ occ, roomName }) => (
  <div className="mb-4 rounded-md border border-line bg-panel/60 p-3 text-sm">
    <p className="font-display text-xs tracking-[0.12em] text-crimson">{occ.courseCode} · Batch {occ.batch}-{occ.section}</p>
    <p className="text-ink">{occ.courseName}</p>
    <p className="text-xs">{fmtDate(occ.eff.date)}, {range12(occ.eff.startTime, occ.eff.endTime)} · {roomName(occ.eff.roomId)} · {occ.eff.teacherName}</p>
  </div>
);

// Room change / reschedule / substitute teacher for ONE occurrence, with a live conflict preview.
function ChangeForm({ kind, occ, onClose }) {
  const { store, actions } = useAcademic();
  const { rooms, roomName } = useRooms();
  const { directory } = useAuth();
  const { addToast } = useApp();
  const e0 = occ.eff;
  const [f, setF] = useState({ roomId: e0.roomId, date: e0.date, startTime: e0.startTime, endTime: e0.endTime, teacherId: occ.override?.teacherId ?? '', reason: '' });
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setServerError(''); setF((s) => ({ ...s, [k]: e.target.value })); };

  const change = kind === 'room' ? { roomId: f.roomId }
    : kind === 'reschedule' ? { date: f.date, startTime: f.startTime, endTime: f.endTime, ...(f.roomId !== e0.roomId ? { roomId: f.roomId } : {}) }
    : f.teacherId ? { teacherId: f.teacherId, teacherName: directory.find((u) => u.id === f.teacherId)?.name } : {};
  const unchanged = kind === 'room' ? f.roomId === e0.roomId : kind === 'substitute' ? (f.teacherId || '') === (occ.override?.teacherId ?? '') : false;
  const preview = useMemo(() => (unchanged ? { conflicts: [] } : actions.previewOccurrence({ id: occ.id, change })), [actions, occ.id, JSON.stringify(change), unchanged, store]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = kind === 'room' ? await actions.changeOccurrenceRoom({ id: occ.id, roomId: f.roomId, reason: f.reason })
        : kind === 'reschedule' ? await actions.rescheduleOccurrence({ id: occ.id, date: f.date, startTime: f.startTime, endTime: f.endTime, roomId: f.roomId !== e0.roomId ? f.roomId : undefined, reason: f.reason })
        : await actions.assignSubstitute({ id: occ.id, teacherId: f.teacherId || null, reason: f.reason });
      if (!res.ok) return setServerError(res.error);
      addToast({ title: 'Class updated', message: res.message, tone: 'success' });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const titles = { room: 'CHANGE ROOM FOR THIS CLASS', reschedule: 'RESCHEDULE THIS CLASS', substitute: 'SUBSTITUTE TEACHER' };
  const teachers = directory.filter((u) => u.role === 'teacher' && u.status === 'active' && u.id !== occ.teacherId);
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <h2 className="text-xl sm:text-2xl">{titles[kind]}</h2>
      <Summary occ={occ} roomName={roomName} />
      {(kind === 'room' || kind === 'reschedule') && (
        <Select label={kind === 'room' ? 'New room' : 'Room (optional change)'} options={rooms.map((r) => ({ value: r.id, label: `${r.name} (${r.id})${r.status !== 'available' ? ` - ${r.status}` : ''}${r.id === occ.roomId ? ' - original' : ''}` }))} value={f.roomId} onChange={set('roomId')} />
      )}
      {kind === 'reschedule' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="New date" type="date" value={f.date} onChange={set('date')} />
          <Input label="Start time" type="time" value={f.startTime} onChange={set('startTime')} />
          <Input label="End time" type="time" value={f.endTime} onChange={set('endTime')} />
        </div>
      )}
      {kind === 'substitute' && (
        <Select label="Teacher for this class only" options={[{ value: '', label: `Original teacher (${occ.teacherName})` }, ...teachers.map((t) => ({ value: t.id, label: `${t.name} (${t.studentId})` }))]} value={f.teacherId} onChange={set('teacherId')} />
      )}
      <Textarea label="Reason (optional)" maxLength={160} value={f.reason} onChange={set('reason')} />
      <p className="text-xs">Only this one class changes. The recurring schedule and the other classes are untouched.</p>
      <ConflictList conflicts={preview.conflicts} ok={!unchanged ? 'No conflicts for this change.' : undefined} />
      <FormAlert>{serverError}</FormAlert>
      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" className="flex-1" disabled={saving || unchanged || preview.conflicts.length > 0}>{saving ? 'SAVING...' : 'SAVE CHANGE'}</Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={saving}>CANCEL</Button>
      </div>
    </form>
  );
}

export default function OccurrenceActionModal({ kind, occ, onClose }) {
  const { actions } = useAcademic();
  const { addToast } = useApp();
  const { roomName } = useRooms();
  const [error, setError] = useState('');
  const open = !!kind && !!occ;

  if (kind === 'cancel') {
    const confirm = async ({ reason, details }) => {
      const res = await actions.cancelOccurrenceByAdmin({ id: occ.id, reason, details });
      if (!res.ok) return setError(res.error);
      addToast({ title: 'Class cancelled', message: 'Cancelled by admin. The room is released for that date.', tone: 'warning' });
      onClose();
    };
    return <ReasonDialog open={open} title="CANCEL THIS CLASS?" confirmLabel="CANCEL CLASS" withDetails error={error} onClose={onClose} onConfirm={confirm}
      message={occ ? `${occ.courseCode} on ${fmtDate(occ.eff.date)}, ${range12(occ.eff.startTime, occ.eff.endTime)}. Only this class is cancelled and the room is released for that date.` : ''} />;
  }

  return (
    <Modal open={open} onClose={onClose} label="Class details" width="max-w-xl">
      {open && kind === 'history' && (
        <div>
          <h2 className="text-xl sm:text-2xl">CLASS HISTORY</h2>
          <p className="mt-1 font-display text-xs tracking-[0.14em] text-crimson">{occ.id}</p>
          <div className="mt-3 flex items-center gap-2"><OccStatusBadge status={occ.disp} /></div>
          <div className="mt-4"><Summary occ={occ} roomName={roomName} /></div>
          {occ.cancellation && (
            <div className="mb-4 rounded-md border border-crimson/40 bg-crimson/10 p-3 text-sm">
              <p className="font-display text-xs tracking-[0.12em] text-crimson">CANCELLATION</p>
              <p className="mt-1 text-ink">{occ.cancellation.reason}{occ.cancellation.details ? `: ${occ.cancellation.details}` : ''}</p>
              <p className="text-xs">{occ.cancellation.byName} ({occ.cancellation.role}) · {new Date(occ.cancellation.at).toLocaleString('en-GB')}</p>
            </div>
          )}
          {occ.override && (
            <p className="mb-4 rounded-md border border-line bg-panel/60 p-3 text-xs">
              Original: {fmtDate(occ.date)}, {range12(occ.startTime, occ.endTime)}, {roomName(occ.roomId)}, {occ.teacherName}
            </p>
          )}
          <HistoryList items={occ.history ?? []} />
        </div>
      )}
      {open && kind !== 'history' && <ChangeForm key={`${kind}-${occ.id}`} kind={kind} occ={occ} onClose={onClose} />}
    </Modal>
  );
}
