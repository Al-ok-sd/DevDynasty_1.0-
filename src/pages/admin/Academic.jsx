import { useSearchParams } from 'react-router-dom';
import PageHead from '../../components/admin/PageHead.jsx';
import SchedulesTab from '../../components/academic/SchedulesTab.jsx';
import OccurrencesTab from '../../components/academic/OccurrencesTab.jsx';
import SemestersTab from '../../components/academic/SemestersTab.jsx';

const TABS = [{ key: 'schedules', label: 'SCHEDULES' }, { key: 'classes', label: 'CLASS OCCURRENCES' }, { key: 'semesters', label: 'SEMESTERS' }];

export default function Academic() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'schedules';
  return (
    <div>
      <PageHead title="ACADEMIC SCHEDULING" subtitle="Browser-local planning preview; edits are not shared and do not block server bookings.">
        <div role="tablist" aria-label="Academic scheduling views" className="flex flex-wrap rounded-md border border-line p-0.5">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setParams({ tab: t.key }, { replace: true })}
              className={`rounded px-4 py-1.5 font-display text-xs tracking-wider transition-colors ${tab === t.key ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>{t.label}</button>
          ))}
        </div>
      </PageHead>
      <p role="note" className="mb-5 rounded-md border border-warn/40 bg-warn/10 p-3 text-sm text-ink">
        This feature is not connected to the booking API. Do not use this preview as the authoritative campus timetable.
      </p>
      {tab === 'schedules' && <SchedulesTab />}
      {tab === 'classes' && <OccurrencesTab />}
      {tab === 'semesters' && <SemestersTab />}
    </div>
  );
}
