import { Fragment } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { daySlots } from '../../utils/availability.js';
import { HOURS, addDays, fromISO, hourLabel, hourOf, toISO } from '../../utils/time.js';

const CELL = {
  free: 'border-ok/30 bg-ok/10 hover:bg-ok/25 cursor-pointer',
  busy: 'border-crimson/30 bg-crimson/20 cursor-not-allowed',
  mine: 'border-ember/50 bg-ember/25 cursor-not-allowed',
  past: 'border-transparent bg-white/[0.03] cursor-not-allowed',
  closed: 'border-warn/20 bg-warn/5 cursor-not-allowed',
  class: 'border-warn/40 bg-warn/15 cursor-not-allowed',
};
const LABEL = { free: 'available', busy: 'booked', mine: 'your booking', past: 'unavailable', closed: 'room closed' };
export const MAX_WEEKS = 8;

export default function WeeklyCalendar({ room, availability, userId, now, weekOffset, setWeekOffset, selection, onPick }) {
  const base = addDays(fromISO(toISO(now)), weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => toISO(addDays(base, i)));
  const byDay = days.map((d) => daySlots(room, d, availability, userId, now));
  const todayISO = toISO(now);
  const sStart = selection.start ? hourOf(selection.start) : null;
  const sEnd = selection.end ? hourOf(selection.end) : null;
  const range = `${fromISO(days[0]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} - ${fromISO(days[6]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="font-display text-sm text-ink">{range}</p>
        <div className="flex gap-2">
          <button onClick={() => setWeekOffset((w) => Math.max(0, w - 1))} disabled={weekOffset === 0} aria-label="Previous week"
            className="rounded border border-line p-1.5 text-mute transition-colors hover:text-ink disabled:opacity-30"><ChevronLeft size={16} /></button>
          <button onClick={() => setWeekOffset((w) => Math.min(MAX_WEEKS, w + 1))} disabled={weekOffset === MAX_WEEKS} aria-label="Next week"
            className="rounded border border-line p-1.5 text-mute transition-colors hover:text-ink disabled:opacity-30"><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[620px] gap-1" style={{ gridTemplateColumns: '52px repeat(7, minmax(0, 1fr))' }}>
          <div />
          {days.map((d) => {
            const dt = fromISO(d);
            return (
              <div key={d} className="py-2 text-center">
                <p className="text-[0.65rem] tracking-widest text-mute">{dt.toLocaleDateString('en-GB', { weekday: 'short' }).toUpperCase()}</p>
                <p className={`font-display text-sm ${d === todayISO ? 'text-crimson' : 'text-ink'}`}>
                  {dt.getDate()} {dt.toLocaleDateString('en-GB', { month: 'short' })}
                </p>
              </div>
            );
          })}

          {HOURS.map((h) => (
            <Fragment key={h}>
              <div className="flex items-center text-xs text-mute">{hourLabel(h)}</div>
              {days.map((d, i) => {
                const slot = byDay[i][h - HOURS[0]];
                const isClass = slot.kind === 'academic';
                const selected = selection.date === d && sStart !== null && sEnd !== null && h >= sStart && h < sEnd;
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={slot.state !== 'free'}
                    onClick={() => onPick(d, h)}
                    aria-label={`${d} ${hourLabel(h)}: ${isClass ? `scheduled class ${slot.reservation.courseCode}` : LABEL[slot.state]}`}
                    title={isClass ? `${slot.reservation.courseCode} ${slot.reservation.courseName}, ${slot.reservation.startTime}-${slot.reservation.endTime}` : undefined}
                    className={`flex h-9 items-center justify-center overflow-hidden rounded border transition-colors ${CELL[isClass ? 'class' : slot.state]} ${
                      selected ? '!border-crimson !bg-crimson/40 shadow-glow' : ''
                    }`}
                  >
                    {slot.state === 'mine' && <Check size={13} className="text-ember" />}
                    {isClass && <span className="truncate px-0.5 font-display text-[0.6rem] text-warn">{slot.reservation.courseCode}</span>}
                  </button>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        {[['bg-ok/40 border-ok/40', 'Available'], ['bg-crimson/30 border-crimson/40', 'Booked'], ['bg-warn/25 border-warn/40', 'Scheduled class'], ['bg-ember/30 border-ember/50', 'Your booking'], ['bg-crimson/50 border-crimson', 'Selected']].map(([c, l]) => (
          <li key={l} className="flex items-center gap-2"><span className={`h-3 w-3 rounded-sm border ${c}`} /> {l}</li>
        ))}
      </ul>
    </div>
  );
}
