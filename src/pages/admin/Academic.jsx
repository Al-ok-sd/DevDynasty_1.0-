import { useSearchParams } from 'react-router-dom';
import PageHead from '../../components/admin/PageHead.jsx';
import SchedulesTab from '../../components/academic/SchedulesTab.jsx';
import OccurrencesTab from '../../components/academic/OccurrencesTab.jsx';
import SemestersTab from '../../components/academic/SemestersTab.jsx';
import { Button } from '../../components/ui/index.js';
import { useAcademic } from '../../context/AcademicContext.jsx';

const TABS = [{ key: 'schedules', label: 'SCHEDULES' }, { key: 'classes', label: 'CLASS OCCURRENCES' }, { key: 'semesters', label: 'SEMESTERS' }];

export default function Academic() {
  const [params, setParams] = useSearchParams();
  const { loading, error, refreshAcademic } = useAcademic();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'schedules';

  if (loading) {
    return <><PageHead title="ACADEMIC SCHEDULING" subtitle="Server-backed campus timetable; active classes reserve their rooms." /><p role="status">Loading academic schedules...</p></>;
  }
  if (error) {
    return (
      <div>
        <PageHead title="ACADEMIC SCHEDULING" subtitle="Server-backed campus timetable; active classes reserve their rooms." />
        <p role="alert" className="mb-4 rounded-md border border-crimson/40 bg-crimson/10 p-3 text-sm text-ink">Could not load academic schedules: {error}</p>
        <Button variant="secondary" onClick={refreshAcademic}>RETRY</Button>
      </div>
    );
  }

  return (
    <div>
      <PageHead title="ACADEMIC SCHEDULING" subtitle="Server-backed campus timetable; active classes reserve their rooms.">
        <div role="tablist" aria-label="Academic scheduling views" className="flex flex-wrap rounded-md border border-line p-0.5">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setParams({ tab: t.key }, { replace: true })}
              className={`rounded px-4 py-1.5 font-display text-xs tracking-wider transition-colors ${tab === t.key ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>{t.label}</button>
          ))}
        </div>
      </PageHead>
      {tab === 'schedules' && <SchedulesTab />}
      {tab === 'classes' && <OccurrencesTab />}
      {tab === 'semesters' && <SemestersTab />}
    </div>
  );
}
