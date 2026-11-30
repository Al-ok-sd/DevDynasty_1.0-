import { useMemo, useState } from 'react';
import { BookOpen, CalendarDays, Clock, DoorOpen, GraduationCap, Hash, Layers, User } from 'lucide-react';
import ConflictList from './ConflictList.jsx';
import FormAlert from '../auth/FormAlert.jsx';
import { Button, Input, Modal, Select, Textarea } from '../ui/index.js';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { DAY_NAMES, DAY_SHORT } from '../../utils/academic.js';
import { addDays, toISO } from '../../utils/time.js';

const blank = (sem) => ({
  courseName: '', courseCode: '', teacherId: '', roomId: '', batch: '', section: '', semesterId: sem?.id ?? '', days: [],
  startTime: '10:00', endTime: '11:30', startDate: sem?.startDate ?? '', endDate: sem?.endDate ?? '', notes: '',
});

function Form({ mode, schedule, onClose }) {
  const { store, semesters, actions, now } = useAcademic();
  const { rooms } = useRooms();
  const { directory } = useAuth();
  const { addToast } = useApp();

  const defaultSem = semesters.find((s) => s.status === 'active') ?? semesters.find((s) => s.status === 'upcoming');
  const [f, setF] = useState(() => (schedule ? {
    courseName: schedule.courseName, courseCode: schedule.courseCode, teacherId: schedule.teacherId, roomId: schedule.roomId, batch: schedule.batch,
    section: schedule.section, semesterId: schedule.semesterId, days: schedule.days, startTime: schedule.startTime, endTime: schedule.endTime,
    startDate: schedule.startDate, endDate: schedule.endDate, notes: schedule.notes ?? '',
  } : blank(defaultSem)));
  const [scope, setScope] = useState('all');
  const [from, setFrom] = useState(() => toISO(addDays(now, 1)));
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const teachers = directory.filter((u) => u.role === 'teacher' && (u.status === 'active' || u.id === schedule?.teacherId));
  const teacher = directory.find((u) => u.id === f.teacherId);
  const semOptions = semesters.filter((s) => (mode === 'add' ? ['active', 'upcoming'].includes(s.status) : s.id === schedule?.semesterId || ['active', 'upcoming'].includes(s.status)));

  const set = (k) => (e) => { setServerError(''); setF((s) => ({ ...s, [k]: e.target.value })); };
  const toggleDay = (d) => setF((s) => ({ ...s, days: s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d].sort() }));
  const pickSemester = (e) => {
    const sem = semesters.find((s) => s.id === e.target.value);
    setF((s) => ({ ...s, semesterId: e.target.value, ...(sem && mode === 'add' ? { startDate: sem.startDate, endDate: sem.endDate } : {}) }));
  };

  const preview = useMemo(
    () => actions.previewSchedule({ input: f, scheduleId: schedule?.id, scope, fromDate: from }),
    // store included so the preview refreshes when other schedules change
    [actions, f, schedule, scope, from, store]
  );
  const fe = {};
  preview.errors.forEach((e) => { if (!fe[e.field]) fe[e.field] = e.message; });
  const show = (k) => (submitted ? fe[k] : undefined);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (!preview.ok) return;
    setSaving(true);
    try {
      const res = mode === 'add' ? await actions.createSchedule(f) : await actions.updateSchedule({ id: schedule.id, input: f, scope, fromDate: from });
      if (!res.ok) return setServerError(res.error);
      addToast({
        title: mode === 'add' ? 'Schedule created' : 'Schedule updated',
        message: mode === 'add' ? `${res.created} classes generated for ${f.courseCode}.` : res.scope === 'future' ? 'Future classes were updated. Earlier classes are unchanged.' : 'Upcoming classes were updated. Past classes are preserved.',
        tone: 'success',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const roomOpts = [{ value: '', label: 'Select room' }, ...rooms.map((r) => ({ value: r.id, label: `${r.name} (${r.id})${r.status !== 'available' ? ` - ${r.status}` : ''}` }))];
  const teacherOpts = [{ value: '', label: 'Select teacher' }, ...teachers.map((t) => ({ value: t.id, label: `${t.name} (${t.studentId})` }))];

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <h2 className="text-xl sm:text-2xl">{mode === 'add' ? 'NEW ACADEMIC SCHEDULE' : `EDIT ${schedule.id}`}</h2>

      {mode === 'edit' && (
        <div role="radiogroup" aria-label="Edit scope" className="grid gap-3 sm:grid-cols-2">
          {[
            ['all', 'Entire recurring schedule', 'Updates all upcoming classes. Past, cancelled and individually changed classes are preserved.'],
            ['future', 'Future classes only', 'Ends this schedule the day before the date below and starts a new linked schedule from that date.'],
          ].map(([key, title, text]) => (
            <button key={key} type="button" role="radio" aria-checked={scope === key} onClick={() => setScope(key)}
              className={`rounded-md border p-3 text-left transition-colors ${scope === key ? 'border-crimson bg-crimson-soft shadow-glow' : 'border-line bg-panel hover:border-crimson/40'}`}>
              <p className="font-display text-sm font-semibold text-ink">{title}</p>
              <p className="mt-1 text-xs">{text}</p>
            </button>
          ))}
          {scope === 'future' && <Input className="sm:col-span-2" label="Changes take effect from" type="date" min={toISO(now)} value={from} onChange={(e) => setFrom(e.target.value)} />}
          <p className="text-xs sm:col-span-2">To change a single class (room, time, substitute teacher or cancellation), use the Class Occurrences tab.</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Input className="sm:col-span-2" label="Course name" icon={BookOpen} placeholder="Data Structures and Algorithms" value={f.courseName} onChange={set('courseName')} error={show('courseName')} />
        <Input label="Course code" icon={Hash} placeholder="CSE 2203" value={f.courseCode} onChange={set('courseCode')} error={show('courseCode')} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Select className="sm:col-span-2" label="Assigned teacher" icon={User} options={teacherOpts} value={f.teacherId} onChange={set('teacherId')} error={show('teacherId')} />
        <Input label="Teacher ID" disabled value={teacher?.studentId ?? ''} placeholder="Auto-filled" />
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Select className="sm:col-span-2" label="Room" icon={DoorOpen} options={roomOpts} value={f.roomId} onChange={set('roomId')} error={show('roomId')} />
        <Input label="Batch" icon={GraduationCap} placeholder="24" value={f.batch} onChange={set('batch')} error={show('batch')} />
        <Input label="Section" icon={Layers} placeholder="A" value={f.section} onChange={set('section')} error={show('section')} />
      </div>

      <Select label="Semester" icon={CalendarDays} options={[{ value: '', label: 'Select semester' }, ...semOptions.map((s) => ({ value: s.id, label: `${s.name} (${s.academicYear})` }))]}
        value={f.semesterId} onChange={pickSemester} error={show('semesterId')} />

      <div>
        <span className="hud-label mb-2 block">Class days</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Class days">
          {DAY_SHORT.map((d, i) => (
            <button key={d} type="button" aria-pressed={f.days.includes(i)} aria-label={DAY_NAMES[i]} onClick={() => toggleDay(i)}
              className={`h-10 min-w-[3.25rem] rounded-md border px-3 font-display text-sm transition-colors ${f.days.includes(i) ? 'border-crimson bg-crimson-soft text-ink shadow-glow' : 'border-line text-mute hover:text-ink'}`}>{d}</button>
          ))}
        </div>
        {show('days') && <p className="mt-1.5 text-xs text-crimson">{fe.days}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Start time" icon={Clock} type="time" value={f.startTime} onChange={set('startTime')} error={show('startTime')} />
        <Input label="End time" icon={Clock} type="time" value={f.endTime} onChange={set('endTime')} error={show('endTime')} />
        <Input label="Semester start date" type="date" value={f.startDate} onChange={set('startDate')} error={show('startDate')} disabled={mode === 'edit' && scope === 'future'} />
        <Input label="Semester end date" type="date" value={f.endDate} onChange={set('endDate')} error={show('endDate')} />
      </div>
      <p className="-mt-2 text-xs">Classes that have already started are not generated. Holidays are skipped automatically.</p>

      <Textarea label="Class notes (optional)" maxLength={300} value={f.notes} onChange={set('notes')} error={show('notes')} />

      <ConflictList conflicts={preview.conflicts} errors={submitted ? preview.errors : []} ok={preview.ok ? 'No conflicts. This schedule can be saved.' : undefined} />
      <FormAlert>{serverError}</FormAlert>

      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" className="flex-1" disabled={saving || (submitted && !preview.ok)}>
          {saving ? 'SAVING...' : mode === 'add' ? 'CREATE SCHEDULE' : scope === 'all' ? 'SAVE ENTIRE SCHEDULE' : 'SAVE FUTURE CHANGES'}
        </Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={saving}>CANCEL</Button>
      </div>
    </form>
  );
}

export default function ScheduleFormModal({ open, onClose, ...rest }) {
  return (
    <Modal open={open} onClose={onClose} label="Schedule form" width="max-w-3xl">
      <Form key={`${rest.mode}-${rest.schedule?.id ?? 'new'}-${open}`} onClose={onClose} {...rest} />
    </Modal>
  );
}
