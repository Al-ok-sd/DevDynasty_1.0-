import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Ban, CalendarCheck, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, DoorOpen, Info, Search, XCircle } from 'lucide-react';
import useAcademicView from '../../components/academic/useAcademicView.js';
import { OccStatusBadge } from '../../components/academic/badges.jsx';
import Pager from '../../components/admin/Pager.jsx';
import FormAlert from '../../components/auth/FormAlert.jsx';
import { Badge, Button, Card, Input, Modal, SectionHeading, Select, Textarea } from '../../components/ui/index.js';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { CANCEL_REASONS, DAY_SHORT, fmtDay, range12 } from '../../utils/academic.js';
import { startsIn } from '../../utils/format.js';
import { addDays, fromISO, toISO } from '../../utils/time.js';

const PAGE = 8;
const TABS = [['today', "TODAY'S CLASSES"], ['upcoming', 'UPCOMING'], ['week', 'WEEKLY TIMETABLE'], ['previous', 'PREVIOUS']];
const LIVE = ['scheduled', 'rescheduled'];

function CancelClassModal({ occ, roomName, onClose }) {
  const { actions } = useAcademic();
  const { addToast } = useApp();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const confirm = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await actions.cancelOccurrenceByTeacher({ id: occ.id, reason, details });
      if (!res.ok) return setError(res.error);
      addToast({ title: 'Class cancelled', message: `${occ.courseCode} on ${fmtDay(occ.eff.date)} was cancelled and the room released.`, tone: 'success' });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={!!occ} onClose={onClose} label="Cancel class">
      {occ && (
        <div>
          <h2 className="text-xl sm:text-2xl">CANCEL THIS CLASS?</h2>
          <div className="mt-4 rounded-md border border-line bg-panel/60 p-3 text-sm">
            <p className="font-display text-xs tracking-[0.12em] text-crimson">{occ.courseCode} · Batch {occ.batch}-{occ.section}</p>
            <p className="text-ink">{occ.courseName}</p>
            <p className="text-xs">{fmtDay(occ.eff.date)}, {range12(occ.eff.startTime, occ.eff.endTime)} · {roomName(occ.eff.roomId)}</p>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs"><Info size={14} className="mt-0.5 shrink-0 text-warn" /> Only this class is cancelled. Your other classes and the recurring schedule are not affected, and the room is released for this date.</p>
          <div className="mt-4 space-y-4">
            <Select label="Reason (required)" options={[{ value: '', label: 'Select a reason' }, ...CANCEL_REASONS.map((r) => ({ value: r, label: r }))]} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} />
            <Textarea label={reason === 'Other' ? 'Details (required)' : 'Additional details (optional)'} maxLength={300} value={details} onChange={(e) => { setDetails(e.target.value); setError(''); }} />
            <FormAlert>{error}</FormAlert>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
            <Button className="flex-1" onClick={confirm} disabled={saving}>{saving ? 'SAVING...' : 'CONFIRM CANCELLATION'}</Button>
            <Button className="flex-1" variant="secondary" onClick={onClose} disabled={saving}>KEEP CLASS</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ClassCard({ o, roomName, now, onCancel, compact }) {
  const live = LIVE.includes(o.disp);
  const upcoming = live && o.start > now;
  const inProgress = live && o.start <= now && o.end > now;
  return (
    <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`surface p-4 ${compact ? 'text-xs' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-xs tracking-[0.12em] text-crimson">{o.courseCode}</p>
          <p className={`font-display font-semibold text-ink ${compact ? 'text-sm' : 'text-base'}`}>{o.courseName}</p>
        </div>
        <OccStatusBadge status={o.disp} />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5 text-ink"><Clock size={13} className="text-crimson" /> {!compact && `${fmtDay(o.eff.date)}, `}{range12(o.eff.startTime, o.eff.endTime)}</span>
        <span className="flex items-center gap-1.5"><DoorOpen size={13} /> {roomName(o.eff.roomId)}</span>
        <span>Batch {o.batch} · Section {o.section}</span>
      </p>
      {o.override && <p className="mt-1 text-xs text-warn">{o.override.date ? `Moved from ${fmtDay(o.date)}. ` : ''}{o.override.roomId ? `Room changed from ${roomName(o.roomId)}. ` : ''}{o.override.teacherId ? 'Substitute assigned.' : ''}</p>}
      {o.cancellation && <p className="mt-2 rounded-md border border-crimson/30 bg-crimson/10 p-2 text-xs text-ink">Cancelled by {o.cancellation.role === 'teacher' ? 'you' : 'an administrator'}: {o.cancellation.reason}{o.cancellation.details ? `. ${o.cancellation.details}` : ''}</p>}
      {(upcoming || inProgress) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-mute">{upcoming ? `Starts in ${startsIn(o.start).toLowerCase()}` : 'In progress'}</span>
          {upcoming ? (
            <Button size="sm" variant="secondary" icon={Ban} onClick={() => onCancel(o)} aria-label={`Cancel ${o.courseCode} on ${o.eff.date}`}>Cancel class</Button>
          ) : (
            <span className="text-xs text-mute">Already started, so it can no longer be cancelled.</span>
          )}
        </div>
      )}
    </motion.li>
  );
}

export default function TeacherSchedule() {
  const { user } = useAuth();
  const { loading, error, refreshAcademic } = useAcademic();
  const { occs, roomName, now } = useAcademicView();
  const [tab, setTab] = useState('today');
  const [week, setWeek] = useState(0);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [cancelling, setCancelling] = useState(null);

  // Only classes currently assigned to this teacher (including substitutions), never another teacher's.
  const mine = useMemo(() => occs.filter((o) => o.eff.teacherId === user.id && o.disp !== 'inactive'), [occs, user.id]);
  const todayISO = toISO(now);
  const byStart = (a, b) => a.start - b.start;
  const search = (o) => !q.trim() || [o.courseName, o.courseCode, `${o.batch}-${o.section}`].some((x) => x.toLowerCase().includes(q.trim().toLowerCase()));

  const today = mine.filter((o) => o.eff.date === todayISO).sort(byStart);
  const upcoming = mine.filter((o) => o.start > now && search(o) && (status === 'all' || (status === 'scheduled' ? LIVE.includes(o.disp) : o.disp.startsWith('cancelled')))).sort(byStart);
  const previous = mine.filter((o) => (o.end <= now || (o.disp.startsWith('cancelled') && o.start <= now)) && search(o)).sort((a, b) => b.start - a.start);

  const weekStart = addDays(fromISO(todayISO), -fromISO(todayISO).getDay() + week * 7);
  const days = Array.from({ length: 7 }, (_, i) => toISO(addDays(weekStart, i)));

  const stats = [
    { label: "TODAY'S CLASSES", value: today.filter((o) => !o.disp.startsWith('cancelled')).length, icon: CalendarCheck, color: 'text-crimson' },
    { label: 'NEXT 7 DAYS', value: mine.filter((o) => LIVE.includes(o.disp) && o.start > now && o.start < addDays(now, 7)).length, icon: CalendarDays, color: 'text-ember' },
    { label: 'COMPLETED', value: mine.filter((o) => o.disp === 'completed').length, icon: CheckCircle2, color: 'text-ok' },
    { label: 'CANCELLED BY YOU', value: mine.filter((o) => o.disp === 'cancelled_by_teacher' && o.cancellation?.by === user.id).length, icon: XCircle, color: 'text-warn' },
  ];

  const paged = (list) => list.slice((Math.min(page, Math.max(1, Math.ceil(list.length / PAGE))) - 1) * PAGE, Math.min(page, Math.max(1, Math.ceil(list.length / PAGE))) * PAGE);
  const pageNow = (list) => Math.min(page, Math.max(1, Math.ceil(list.length / PAGE)));
  const switchTab = (k) => { setTab(k); setPage(1); setQ(''); setStatus('all'); };
  const list = (items, empty) => items.length ? (
    <ul className="space-y-4">{items.map((o) => <ClassCard key={o.id} o={o} roomName={roomName} now={now} onCancel={setCancelling} />)}</ul>
  ) : (
    <Card variant="glass" className="flex flex-col items-center py-14 text-center"><CalendarDays size={34} className="text-crimson" /><h3 className="mt-4 text-ink">{empty}</h3></Card>
  );

  if (loading) {
    return <div className="space-y-6"><SectionHeading as="h1" title="MY ACADEMIC SCHEDULE" subtitle="Server-backed campus timetable." className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" /><p role="status">Loading academic schedules...</p></div>;
  }
  if (error) {
    return <div className="space-y-6"><SectionHeading as="h1" title="MY ACADEMIC SCHEDULE" subtitle="Server-backed campus timetable." className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" /><p role="alert" className="rounded-md border border-crimson/40 bg-crimson/10 p-3 text-sm text-ink">Could not load academic schedules: {error}</p><Button variant="secondary" onClick={refreshAcademic}>RETRY</Button></div>;
  }

  return (
    <div className="space-y-6">
      <SectionHeading as="h1" title="MY ACADEMIC SCHEDULE" subtitle="Your current classes from the server-managed campus timetable." className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} variant="glass" hud>
            <div className="flex items-start justify-between"><span className="hud-label">{s.label}</span><s.icon size={18} className={s.color} /></div>
            <p className="mt-3 font-display text-3xl font-bold text-ink">{s.value}</p>
          </Card>
        ))}
      </div>

      <div role="tablist" aria-label="Schedule views" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)}
            className={`shrink-0 rounded-md border px-3.5 py-2 font-display text-xs tracking-wider transition-colors ${tab === k ? 'border-crimson bg-crimson-soft text-ink shadow-glow' : 'border-line text-mute hover:text-ink'}`}>{label}</button>
        ))}
      </div>

      {tab === 'today' && list(today, 'No classes today')}

      {(tab === 'upcoming' || tab === 'previous') && (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
            <Input label="Search" icon={Search} placeholder="Course, code or batch" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            {tab === 'upcoming' && <Select label="Status" options={[{ value: 'all', label: 'All' }, { value: 'scheduled', label: 'Scheduled' }, { value: 'cancelled', label: 'Cancelled' }]} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} />}
          </div>
          {list(paged(tab === 'upcoming' ? upcoming : previous), tab === 'upcoming' ? 'No upcoming classes' : 'No previous classes')}
          <Pager page={pageNow(tab === 'upcoming' ? upcoming : previous)} total={(tab === 'upcoming' ? upcoming : previous).length} pageSize={PAGE} onChange={setPage} />
        </>
      )}

      {tab === 'week' && (
        <div>
          <div className="mb-4 flex items-center justify-between">
            <p className="font-display text-sm text-ink">{fmtDay(days[0])} - {fmtDay(days[6])}</p>
            <div className="flex items-center gap-2">
              {week !== 0 && <Button size="sm" variant="ghost" onClick={() => setWeek(0)}>This week</Button>}
              <button aria-label="Previous week" onClick={() => setWeek((w) => w - 1)} className="rounded border border-line p-1.5 text-mute hover:text-ink"><ChevronLeft size={16} /></button>
              <button aria-label="Next week" onClick={() => setWeek((w) => w + 1)} className="rounded border border-line p-1.5 text-mute hover:text-ink"><ChevronRight size={16} /></button>
            </div>
          </div>
          <div className="overflow-x-auto pb-2">
            <div className="grid min-w-[980px] grid-cols-7 gap-3">
              {days.map((d, i) => {
                const items = mine.filter((o) => o.eff.date === d).sort(byStart);
                return (
                  <div key={d} className={`rounded-lg border p-2.5 ${d === todayISO ? 'border-crimson/60 bg-crimson-soft' : 'border-line bg-panel/40'}`}>
                    <p className="mb-2 text-center font-display text-xs tracking-[0.14em]"><span className={d === todayISO ? 'text-crimson' : 'text-mute'}>{DAY_SHORT[i].toUpperCase()}</span> <span className="text-ink">{fromISO(d).getDate()}</span></p>
                    {items.length ? <ul className="space-y-2">{items.map((o) => <ClassCard key={o.id} o={o} roomName={roomName} now={now} onCancel={setCancelling} compact />)}</ul> : <p className="py-6 text-center text-xs text-mute">No classes</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <CancelClassModal occ={cancelling} roomName={roomName} onClose={() => setCancelling(null)} />
    </div>
  );
}
