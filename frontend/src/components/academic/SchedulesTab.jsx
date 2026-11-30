import { Fragment, useMemo, useState } from 'react';
import { Ban, Eye, Pencil, Plus, Power, PowerOff, Search } from 'lucide-react';
import ScheduleFormModal from './ScheduleFormModal.jsx';
import ScheduleDetailModal from './ScheduleDetailModal.jsx';
import ReasonDialog from './ReasonDialog.jsx';
import useAcademicView from './useAcademicView.js';
import { ScheduleStatusBadge } from './badges.jsx';
import IconButton from '../admin/IconButton.jsx';
import Pager from '../admin/Pager.jsx';
import { TD, TH, TR } from '../admin/table.js';
import { Button, ConfirmModal, Input, Select } from '../ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { DAY_SHORT, range12, toMin } from '../../utils/academic.js';

const PAGE = 10;
const ALL = (label) => ({ value: 'all', label });
const SORTS = [['course', 'Course name'], ['code', 'Course code'], ['teacher', 'Teacher'], ['room', 'Room'], ['time', 'Start time'], ['newest', 'Newest first']].map(([value, label]) => ({ value, label }));
const GROUPS = [['none', 'No grouping'], ['teacher', 'Group by teacher'], ['course', 'Group by course'], ['room', 'Group by room'], ['batch', 'Group by batch'], ['section', 'Group by section'], ['semester', 'Group by semester']].map(([value, label]) => ({ value, label }));
const INIT = { q: '', semester: 'all', teacher: 'all', room: 'all', batch: 'all', section: 'all', status: 'all', sort: 'course', group: 'none' };

export default function SchedulesTab() {
  const v = useAcademicView();
  const { schedules, semesters, occs, rooms, roomName, sem, actions, now } = v;
  const { addToast } = useApp();
  const [f, setF] = useState(INIT);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ open: false, mode: 'add', schedule: null });
  const [detail, setDetail] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [error, setError] = useState('');

  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPage(1); };
  const counts = useMemo(() => {
    const m = new Map();
    occs.forEach((o) => {
      const c = m.get(o.scheduleId) ?? { upcoming: 0, done: 0, cancelled: 0 };
      if (o.disp === 'scheduled' || o.disp === 'rescheduled') c.upcoming++;
      else if (o.disp === 'completed') c.done++;
      else if (o.disp.startsWith('cancelled')) c.cancelled++;
      m.set(o.scheduleId, c);
    });
    return m;
  }, [occs]);

  const uniq = (fn) => [...new Set(schedules.map(fn))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
  const teacherOpts = [ALL('All teachers'), ...[...new Map(schedules.map((s) => [s.teacherId, s.teacherName])).entries()].map(([value, label]) => ({ value, label }))];
  const key = { teacher: (s) => s.teacherName, course: (s) => `${s.courseCode} ${s.courseName}`, room: (s) => roomName(s.roomId), batch: (s) => `Batch ${s.batch}`, section: (s) => `Section ${s.section}`, semester: (s) => sem.get(s.semesterId)?.name ?? s.semesterId };

  const list = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const sorters = {
      course: (a, b) => a.courseName.localeCompare(b.courseName), code: (a, b) => a.courseCode.localeCompare(b.courseCode),
      teacher: (a, b) => a.teacherName.localeCompare(b.teacherName), room: (a, b) => roomName(a.roomId).localeCompare(roomName(b.roomId)),
      time: (a, b) => toMin(a.startTime) - toMin(b.startTime), newest: (a, b) => (a.createdAt < b.createdAt ? 1 : -1),
    };
    const base = schedules.filter((s) =>
      (f.semester === 'all' || s.semesterId === f.semester) && (f.teacher === 'all' || s.teacherId === f.teacher) && (f.room === 'all' || s.roomId === f.room) &&
      (f.batch === 'all' || s.batch === f.batch) && (f.section === 'all' || s.section === f.section) && (f.status === 'all' || s.status === f.status) &&
      (!q || [s.courseName, s.courseCode, s.teacherName, s.id].some((x) => x.toLowerCase().includes(q)))
    );
    const sorted = [...base].sort(sorters[f.sort]);
    return f.group === 'none' ? sorted : sorted.sort((a, b) => key[f.group](a).localeCompare(key[f.group](b)));
  }, [schedules, f, roomName, sem]);

  const current = Math.min(page, Math.max(1, Math.ceil(list.length / PAGE)));
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const dirty = JSON.stringify(f) !== JSON.stringify(INIT);

  const toast = (res, ok) => addToast(res.ok ? { ...ok, tone: 'success' } : { title: 'Action failed', message: res.error, tone: 'danger' });
  const activate = async (s) => toast(await actions.setScheduleStatus({ id: s.id, status: 'active' }), { title: 'Schedule activated', message: `${s.courseCode} is live again.` });
  const confirmDeactivate = async () => {
    const res = await actions.setScheduleStatus({ id: deactivating.id, status: 'inactive' });
    toast(res, { title: 'Schedule deactivated', message: `${deactivating.courseCode} no longer holds its room.` });
    if (res.ok) setDeactivating(null);
  };
  const confirmCancel = async ({ reason }) => {
    const res = await actions.cancelSchedule({ id: cancelling.id, reason });
    if (!res.ok) return setError(res.error);
    toast(res, { title: 'Schedule cancelled', message: `${res.count} upcoming classes cancelled. Past classes are preserved.` });
    setCancelling(null);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <p className="max-w-xl text-sm">Recurring weekly classes. Each schedule generates individual class occurrences for the semester.</p>
        <Button icon={Plus} onClick={() => setForm({ open: true, mode: 'add', schedule: null })}>NEW SCHEDULE</Button>
      </div>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input className="lg:col-span-2" label="Search" icon={Search} placeholder="Course, code, teacher or ID" value={f.q} onChange={set('q')} />
        <Select label="Semester" options={[ALL('All semesters'), ...semesters.map((s) => ({ value: s.id, label: s.name }))]} value={f.semester} onChange={set('semester')} />
        <Select label="Teacher" options={teacherOpts} value={f.teacher} onChange={set('teacher')} />
        <Select label="Room" options={[ALL('All rooms'), ...rooms.map((r) => ({ value: r.id, label: r.name }))]} value={f.room} onChange={set('room')} />
        <Select label="Batch" options={[ALL('All batches'), ...uniq((s) => s.batch).map((b) => ({ value: b, label: `Batch ${b}` }))]} value={f.batch} onChange={set('batch')} />
        <Select label="Section" options={[ALL('All sections'), ...uniq((s) => s.section).map((b) => ({ value: b, label: `Section ${b}` }))]} value={f.section} onChange={set('section')} />
        <Select label="Status" options={[ALL('All statuses'), { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'cancelled', label: 'Cancelled' }]} value={f.status} onChange={set('status')} />
        <Select label="Sort by" options={SORTS} value={f.sort} onChange={set('sort')} />
        <Select label="View" options={GROUPS} value={f.group} onChange={set('group')} />
        {dirty && <div className="flex items-end"><Button variant="ghost" size="sm" onClick={() => { setF(INIT); setPage(1); }}>Reset filters</Button></div>}
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[1040px] text-left text-sm">
          <thead><tr>{['Course', 'Teacher', 'Room', 'Batch / Section', 'Days', 'Time', 'Semester', 'Upcoming', 'Status', 'Actions'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((s, i) => {
              const c = counts.get(s.id) ?? { upcoming: 0 };
              const head = f.group !== 'none' && (i === 0 || key[f.group](rows[i - 1]) !== key[f.group](s));
              return (
                <Fragment key={s.id}>
                  {head && <tr><td colSpan={10} className="bg-crimson-soft px-4 py-2 font-display text-xs tracking-[0.16em] text-ink">{key[f.group](s).toUpperCase()}</td></tr>}
                  <tr className={TR}>
                    <td className={TD}><p className="font-display font-semibold text-ink">{s.courseName}</p><p className="text-xs">{s.courseCode} · {s.id}{s.splitFrom ? ` · from ${s.splitFrom}` : ''}</p></td>
                    <td className={TD}><p className="text-ink">{s.teacherName}</p><p className="text-xs">{s.teacherStaffId}</p></td>
                    <td className={TD}>{roomName(s.roomId)}</td>
                    <td className={TD}>Batch {s.batch} · {s.section}</td>
                    <td className={`${TD} whitespace-nowrap`}>{s.days.map((d) => DAY_SHORT[d]).join(', ')}</td>
                    <td className={`${TD} whitespace-nowrap`}>{range12(s.startTime, s.endTime)}</td>
                    <td className={TD}>{sem.get(s.semesterId)?.name ?? s.semesterId}</td>
                    <td className={TD}>{c.upcoming}</td>
                    <td className={TD}><ScheduleStatusBadge status={s.status} /></td>
                    <td className={TD}>
                      <div className="flex gap-2">
                        <IconButton icon={Eye} label={`View ${s.courseCode}`} onClick={() => setDetail(s)} />
                        {s.status !== 'cancelled' && <IconButton icon={Pencil} label={`Edit ${s.courseCode}`} onClick={() => setForm({ open: true, mode: 'edit', schedule: s })} />}
                        {s.status === 'active' && <IconButton icon={PowerOff} label={`Deactivate ${s.courseCode}`} onClick={() => setDeactivating(s)} />}
                        {s.status === 'inactive' && <IconButton icon={Power} label={`Activate ${s.courseCode}`} tone="ok" onClick={() => activate(s)} />}
                        {s.status !== 'cancelled' && <IconButton icon={Ban} label={`Cancel schedule ${s.courseCode}`} tone="danger" onClick={() => { setError(''); setCancelling(s); }} />}
                      </div>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
            {!rows.length && (
              <tr><td colSpan={10} className="px-4 py-12 text-center">
                {schedules.length ? 'No schedules match these filters.' : 'No academic schedules yet. Create the first recurring schedule.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Pager page={current} total={list.length} pageSize={PAGE} onChange={setPage} /></div>

      <ScheduleFormModal open={form.open} mode={form.mode} schedule={form.schedule} onClose={() => setForm((s) => ({ ...s, open: false }))} />
      <ScheduleDetailModal schedule={detail} onClose={() => setDetail(null)} />
      <ConfirmModal open={!!deactivating} onClose={() => setDeactivating(null)} onConfirm={confirmDeactivate} title="DEACTIVATE SCHEDULE?" confirmLabel="DEACTIVATE" cancelLabel="KEEP ACTIVE"
        message={deactivating ? `${deactivating.courseCode} will stop holding ${roomName(deactivating.roomId)}. Upcoming classes are kept and return when you reactivate it. Past classes are unchanged.` : ''} />
      <ReasonDialog open={!!cancelling} title="CANCEL ENTIRE SCHEDULE?" confirmLabel="CANCEL SCHEDULE" error={error}
        message={cancelling ? `All upcoming classes of ${cancelling.courseCode} will be cancelled by the admin. Past classes and every record are kept. This cannot be undone.` : ''}
        onClose={() => setCancelling(null)} onConfirm={confirmCancel} />
    </div>
  );
}
