import { Modal } from '../ui/index.js';
import { ScheduleStatusBadge } from './badges.jsx';
import useAcademicView from './useAcademicView.js';
import { DAY_NAMES, range12 } from '../../utils/academic.js';
import { fmtDate } from '../../utils/time.js';

export const HistoryList = ({ items }) => (
  <ol className="space-y-3">
    {[...items].reverse().map((h, i) => (
      <li key={i} className="rounded-md border border-line bg-panel/60 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-xs tracking-[0.12em] text-crimson">{h.action.replace(/_/g, ' ').toUpperCase()}</span>
          <span className="text-xs">{new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <p className="mt-1 text-ink">{h.detail}</p>
        <p className="text-xs">{h.byName} ({h.role})</p>
      </li>
    ))}
  </ol>
);

// Read-only details and change history for a schedule.
export default function ScheduleDetailModal({ schedule: s, onClose }) {
  const { roomName, sem, occs } = useAcademicView();
  const mine = s ? occs.filter((o) => o.scheduleId === s.id) : [];
  const n = (pred) => mine.filter(pred).length;
  return (
    <Modal open={!!s} onClose={onClose} label="Schedule details" width="max-w-2xl">
      {s && (
        <div>
          <p className="font-display text-xs tracking-[0.16em] text-crimson">{s.id} · {s.courseCode}</p>
          <h2 className="mt-1 text-xl sm:text-2xl">{s.courseName}</h2>
          <div className="mt-2"><ScheduleStatusBadge status={s.status} /></div>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            {[
              ['Teacher', `${s.teacherName} (${s.teacherStaffId})`], ['Room', roomName(s.roomId)], ['Batch / Section', `${s.batch} / ${s.section}`],
              ['Semester', sem.get(s.semesterId)?.name ?? s.semesterId], ['Days', s.days.map((d) => DAY_NAMES[d]).join(', ')], ['Time', range12(s.startTime, s.endTime)],
              ['Dates', `${fmtDate(s.startDate)} to ${fmtDate(s.endDate)}`], ['Revision', s.revision ?? 1],
            ].map(([k, v]) => <div key={k}><dt className="hud-label">{k}</dt><dd className="mt-1 text-ink">{v}</dd></div>)}
          </dl>
          {s.notes && <p className="mt-4 rounded-md border border-line bg-panel/60 p-3 text-sm text-ink">{s.notes}</p>}
          {s.cancelReason && <p className="mt-4 text-sm text-warn">Cancelled: {s.cancelReason}</p>}
          <div className="mt-5 grid grid-cols-4 gap-2 text-center text-xs">
            {[['Upcoming', n((o) => ['scheduled', 'rescheduled'].includes(o.disp))], ['Completed', n((o) => o.disp === 'completed')], ['Cancelled', n((o) => o.disp.startsWith('cancelled'))], ['Total', mine.length]].map(([k, v]) => (
              <div key={k} className="rounded-md border border-line bg-panel/60 p-2"><p className="font-display text-lg text-ink">{v}</p>{k}</div>
            ))}
          </div>
          <h3 className="mb-3 mt-6 font-display text-sm tracking-[0.16em] text-ink">HISTORY</h3>
          <HistoryList items={s.history ?? []} />
        </div>
      )}
    </Modal>
  );
}
