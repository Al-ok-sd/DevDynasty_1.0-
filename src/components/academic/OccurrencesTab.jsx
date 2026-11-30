import { useMemo, useState } from 'react';
import { Ban, CalendarClock, DoorOpen, History, Search, UserCog } from 'lucide-react';
import OccurrenceActionModal from './OccurrenceModals.jsx';
import useAcademicView from './useAcademicView.js';
import { OccStatusBadge } from './badges.jsx';
import IconButton from '../admin/IconButton.jsx';
import Pager from '../admin/Pager.jsx';
import { TD, TH, TR } from '../admin/table.js';
import { Badge, Button, Input, Select } from '../ui/index.js';
import { ACTIVE_OCC, OCC_STATUS, fmtDay, range12 } from '../../utils/academic.js';

const PAGE = 10;
const INIT = { q: '', semester: 'all', teacher: 'all', room: 'all', status: 'all', when: 'upcoming', date: '' };
const WHEN = [{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }, { value: 'all', label: 'All dates' }];

export default function OccurrencesTab() {
  const { occs, semesters, rooms, roomName, now } = useAcademicView();
  const [f, setF] = useState(INIT);
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState({ kind: null, occ: null });
  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPage(1); };

  const list = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const out = occs.filter((o) =>
      (f.semester === 'all' || o.semesterId === f.semester) && (f.teacher === 'all' || o.eff.teacherId === f.teacher) && (f.room === 'all' || o.eff.roomId === f.room) &&
      (f.status === 'all' || o.disp === f.status) && (!f.date || o.eff.date === f.date) &&
      (f.when === 'all' || (f.when === 'upcoming' ? o.end > now : o.end <= now)) &&
      (!q || [o.courseName, o.courseCode, o.eff.teacherName, o.id, `${o.batch}${o.section}`, `${o.batch}-${o.section}`].some((x) => x.toLowerCase().includes(q)))
    );
    return out.sort((a, b) => (f.when === 'past' ? b.start - a.start : a.start - b.start));
  }, [occs, f, now]);

  const current = Math.min(page, Math.max(1, Math.ceil(list.length / PAGE)));
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const teachers = [...new Map(occs.map((o) => [o.eff.teacherId, o.eff.teacherName])).entries()].map(([value, label]) => ({ value, label }));
  const editable = (o) => ACTIVE_OCC.includes(o.status) && o.disp !== 'inactive' && o.start > now;
  const cancellable = (o) => ACTIVE_OCC.includes(o.status) && o.disp !== 'inactive' && o.end > now;
  const open = (kind, occ) => setModal({ kind, occ });
  const dirty = JSON.stringify(f) !== JSON.stringify(INIT);

  return (
    <div>
      <p className="mb-5 max-w-2xl text-sm">Individual classes on specific dates. Cancel, move, change the room or assign a substitute for one class without touching the recurring schedule.</p>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input className="lg:col-span-2" label="Search" icon={Search} placeholder="Course, code, teacher, batch or ID" value={f.q} onChange={set('q')} />
        <Select label="Show" options={WHEN} value={f.when} onChange={set('when')} />
        <Input label="Date" type="date" value={f.date} onChange={set('date')} />
        <Select label="Semester" options={[{ value: 'all', label: 'All semesters' }, ...semesters.map((s) => ({ value: s.id, label: s.name }))]} value={f.semester} onChange={set('semester')} />
        <Select label="Teacher" options={[{ value: 'all', label: 'All teachers' }, ...teachers]} value={f.teacher} onChange={set('teacher')} />
        <Select label="Room" options={[{ value: 'all', label: 'All rooms' }, ...rooms.map((r) => ({ value: r.id, label: r.name }))]} value={f.room} onChange={set('room')} />
        <Select label="Status" options={[{ value: 'all', label: 'All statuses' }, ...Object.entries(OCC_STATUS).map(([value, v]) => ({ value, label: v.label }))]} value={f.status} onChange={set('status')} />
      </div>
      {dirty && <div className="mb-4"><Button variant="ghost" size="sm" onClick={() => { setF(INIT); setPage(1); }}>Reset filters</Button></div>}

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[1000px] text-left text-sm">
          <thead><tr>{['Date', 'Time', 'Course', 'Teacher', 'Room', 'Batch / Section', 'Status', 'Actions'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.id} className={TR}>
                <td className={`${TD} whitespace-nowrap`}>{fmtDay(o.eff.date)}</td>
                <td className={`${TD} whitespace-nowrap`}>{range12(o.eff.startTime, o.eff.endTime)}</td>
                <td className={TD}><p className="font-display font-semibold text-ink">{o.courseCode}</p><p className="max-w-[200px] truncate text-xs">{o.courseName}</p></td>
                <td className={TD}><p className="text-ink">{o.eff.teacherName}</p>{o.override?.teacherId && <Badge tone="warning">Substitute</Badge>}</td>
                <td className={TD}><p className="text-ink">{roomName(o.eff.roomId)}</p>{o.override?.roomId && <Badge tone="warning">Room changed</Badge>}</td>
                <td className={TD}>{o.batch} · {o.section}</td>
                <td className={TD}><OccStatusBadge status={o.disp} /></td>
                <td className={TD}>
                  <div className="flex gap-2">
                    {editable(o) && (<>
                      <IconButton icon={DoorOpen} label={`Change room for ${o.courseCode} on ${o.eff.date}`} onClick={() => open('room', o)} />
                      <IconButton icon={CalendarClock} label={`Reschedule ${o.courseCode} on ${o.eff.date}`} onClick={() => open('reschedule', o)} />
                      <IconButton icon={UserCog} label={`Substitute teacher for ${o.courseCode} on ${o.eff.date}`} onClick={() => open('substitute', o)} />
                    </>)}
                    {cancellable(o) && <IconButton icon={Ban} label={`Cancel ${o.courseCode} on ${o.eff.date}`} tone="danger" onClick={() => open('cancel', o)} />}
                    <IconButton icon={History} label={`History of ${o.courseCode} on ${o.eff.date}`} onClick={() => open('history', o)} />
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="px-4 py-12 text-center">{occs.length ? 'No classes match these filters.' : 'No class occurrences yet. They appear when you create a schedule.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Pager page={current} total={list.length} pageSize={PAGE} onChange={setPage} /></div>
      <OccurrenceActionModal kind={modal.kind} occ={modal.occ} onClose={() => setModal({ kind: null, occ: null })} />
    </div>
  );
}
