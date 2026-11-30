import { useState } from 'react';
import { Eye, Pencil, Plus, Power, PowerOff } from 'lucide-react';
import SemesterFormModal from './SemesterFormModal.jsx';
import useAcademicView from './useAcademicView.js';
import { SemesterStatusBadge } from './badges.jsx';
import IconButton from '../admin/IconButton.jsx';
import { TD, TH, TR } from '../admin/table.js';
import { Button, ConfirmModal, Modal } from '../ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { fmtDate } from '../../utils/time.js';

const FILTERS = ['all', 'active', 'upcoming', 'completed', 'inactive'];

export default function SemestersTab() {
  const { semesters, schedules, occs, actions } = useAcademicView();
  const { addToast } = useApp();
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState({ open: false, mode: 'add', semester: null });
  const [view, setView] = useState(null);
  const [deactivating, setDeactivating] = useState(null);

  const list = [...semesters].filter((s) => filter === 'all' || s.status === filter).sort((a, b) => (a.startDate < b.startDate ? 1 : -1));
  const toast = (res, ok) => addToast(res.ok ? { ...ok, tone: 'success' } : { title: 'Action failed', message: res.error, tone: 'danger' });
  const activate = async (s) => toast(await actions.setSemesterStatus({ id: s.id, status: 'active' }), { title: 'Semester activated', message: `${s.name} is active.` });
  const deactivate = async () => {
    const res = await actions.setSemesterStatus({ id: deactivating.id, status: 'inactive' });
    toast(res, { title: 'Semester deactivated', message: `${deactivating.name} no longer holds rooms.` });
    if (res.ok) setDeactivating(null);
  };
  const countFor = (s) => ({ sch: schedules.filter((x) => x.semesterId === s.id).length, occ: occs.filter((o) => o.semesterId === s.id).length });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div role="tablist" aria-label="Semester filter" className="flex flex-wrap rounded-md border border-line p-0.5">
          {FILTERS.map((k) => (
            <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
              className={`rounded px-3.5 py-1.5 font-display text-xs tracking-wider transition-colors ${filter === k ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>{k.toUpperCase()}</button>
          ))}
        </div>
        <Button icon={Plus} onClick={() => setForm({ open: true, mode: 'add', semester: null })}>NEW SEMESTER</Button>
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead><tr>{['Semester', 'Academic year', 'Dates', 'Holidays', 'Schedules', 'Classes', 'Status', 'Actions'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {list.map((s) => {
              const c = countFor(s);
              return (
                <tr key={s.id} className={TR}>
                  <td className={TD}><p className="font-display font-semibold text-ink">{s.name}</p><p className="text-xs">{s.id}</p></td>
                  <td className={TD}>{s.academicYear}</td>
                  <td className={`${TD} whitespace-nowrap`}>{fmtDate(s.startDate)} to {fmtDate(s.endDate)}</td>
                  <td className={TD}>{s.holidays.length}</td>
                  <td className={TD}>{c.sch}</td>
                  <td className={TD}>{c.occ}</td>
                  <td className={TD}><SemesterStatusBadge status={s.status} /></td>
                  <td className={TD}>
                    <div className="flex gap-2">
                      <IconButton icon={Eye} label={`View ${s.name}`} onClick={() => setView(s)} />
                      <IconButton icon={Pencil} label={`Edit ${s.name}`} onClick={() => setForm({ open: true, mode: 'edit', semester: s })} />
                      {s.status === 'inactive' ? <IconButton icon={Power} label={`Activate ${s.name}`} tone="ok" onClick={() => activate(s)} />
                        : <IconButton icon={PowerOff} label={`Deactivate ${s.name}`} onClick={() => setDeactivating(s)} />}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={8} className="px-4 py-12 text-center">{semesters.length ? 'No semesters with this status.' : 'No semesters yet. Create the first one.'}</td></tr>}
          </tbody>
        </table>
      </div>

      <SemesterFormModal open={form.open} mode={form.mode} semester={form.semester} onClose={() => setForm((s) => ({ ...s, open: false }))} />
      <ConfirmModal open={!!deactivating} onClose={() => setDeactivating(null)} onConfirm={deactivate} title="DEACTIVATE SEMESTER?" confirmLabel="DEACTIVATE" cancelLabel="KEEP"
        message={deactivating ? `${deactivating.name} will stop holding rooms and its schedules become inactive. Existing records are kept and it can be reactivated.` : ''} />
      <Modal open={!!view} onClose={() => setView(null)} label="Semester details">
        {view && (
          <div>
            <h2 className="text-xl sm:text-2xl">{view.name}</h2>
            <div className="mt-2"><SemesterStatusBadge status={view.status} /></div>
            <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              {[['Academic year', view.academicYear], ['Dates', `${fmtDate(view.startDate)} to ${fmtDate(view.endDate)}`], ['Schedules', countFor(view).sch], ['Class occurrences', countFor(view).occ]].map(([k, v]) => (
                <div key={k}><dt className="hud-label">{k}</dt><dd className="mt-1 text-ink">{v}</dd></div>
              ))}
            </dl>
            <h3 className="mb-2 mt-5 font-display text-sm tracking-[0.16em] text-ink">HOLIDAYS</h3>
            {view.holidays.length ? <ul className="space-y-1.5 text-sm">{view.holidays.map((h) => <li key={h.date} className="flex justify-between gap-4"><span className="text-ink">{h.name}</span><span>{fmtDate(h.date)}</span></li>)}</ul> : <p className="text-sm">No holidays.</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
