import { AlertTriangle, CheckCircle2 } from 'lucide-react';

const LABEL = { room: 'ROOM', teacher: 'TEACHER', batch: 'BATCH / SECTION', booking: 'BOOKING', room_status: 'ROOM STATUS' };

// Shows blocking problems for a schedule or change. `ok` renders a green all-clear when nothing is wrong.
export default function ConflictList({ conflicts = [], errors = [], ok }) {
  if (!conflicts.length && !errors.length) {
    return ok ? (
      <p role="status" className="flex items-center gap-2 rounded-md border border-ok/40 bg-ok/10 p-3 text-sm text-ink"><CheckCircle2 size={16} className="text-ok" /> {ok}</p>
    ) : null;
  }
  return (
    <div role="alert" className="rounded-md border border-crimson/60 bg-crimson/10 p-3.5">
      <p className="flex items-center gap-2 font-display text-xs font-semibold tracking-[0.14em] text-crimson"><AlertTriangle size={15} /> {conflicts.length ? `${conflicts.length} CONFLICT${conflicts.length > 1 ? 'S' : ''} FOUND` : 'FIX THESE FIRST'}</p>
      <ul className="mt-2 space-y-2 text-sm text-ink">
        {conflicts.map((c, i) => (
          <li key={i}><span className="mr-2 rounded border border-crimson/50 px-1.5 py-0.5 font-display text-[0.65rem] tracking-wider text-crimson">{LABEL[c.type] ?? 'CONFLICT'}</span>{c.message}</li>
        ))}
        {errors.map((e, i) => <li key={`e${i}`}>{e.message}</li>)}
      </ul>
    </div>
  );
}
