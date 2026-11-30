import { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import SecurityMonitor from '../../components/security/SecurityMonitor.jsx';
import Pager from '../../components/admin/Pager.jsx';
import { SeverityBadge } from '../../components/admin/badges.jsx';
import { TD, TH, TR } from '../../components/admin/table.js';
import { Button, ConfirmModal, Input, Select } from '../../components/ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const PAGE = 12;
const SEV = [{ value: 'all', label: 'All severities' }, { value: 'info', label: 'Info' }, { value: 'warning', label: 'Warning' }, { value: 'critical', label: 'Critical' }];
const TYPES = [{ value: 'all', label: 'All types' }, ...['auth', 'booking', 'academic', 'room', 'user', 'system', 'qr', 'security'].map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))];
const fmt = (iso) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function EventLog() {
  const { logs, log, clearLogs } = useAudit();
  const { user } = useAuth();
  const { addToast } = useApp();
  const [f, setF] = useState({ q: '', severity: 'all', type: 'all' });
  const [page, setPage] = useState(1);
  const [clearing, setClearing] = useState(false);

  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPage(1); };
  const list = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    return logs.filter((l) =>
      (f.severity === 'all' || l.severity === f.severity) &&
      (f.type === 'all' || l.type === f.type) &&
      (!s || [l.message, l.actor].some((v) => v.toLowerCase().includes(s)))
    );
  }, [logs, f]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const alerts = logs.filter((l) => l.severity !== 'info').length;

  const exportCsv = () => {
    const rowsOut = [['time', 'severity', 'type', 'actor', 'message'], ...list.map((l) => [l.time, l.severity, l.type, l.actor, l.message])];
    const csv = rowsOut.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'campusspace-security-log.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    addToast({ title: 'Log exported', message: `${list.length} entries saved as CSV.`, tone: 'success' });
  };

  const confirmClear = () => {
    clearLogs();
    log({ type: 'system', severity: 'warning', actor: user.email, message: 'Security log cleared' });
    setClearing(false);
    setPage(1);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm">{logs.length} events recorded, {alerts} warnings or critical alerts.</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" icon={Download} onClick={exportCsv} disabled={!list.length}>EXPORT CSV</Button>
          <Button variant="ghost" icon={Trash2} onClick={() => setClearing(true)} disabled={!logs.length}>Clear log</Button>
        </div>
      </div>

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Input label="Search" icon={Search} placeholder="Message or user" value={f.q} onChange={set('q')} />
        <Select label="Severity" options={SEV} value={f.severity} onChange={set('severity')} />
        <Select label="Type" options={TYPES} value={f.type} onChange={set('type')} />
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead><tr>{['Time', 'Severity', 'Type', 'Actor', 'Event'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.id} className={TR}>
                <td className={`${TD} whitespace-nowrap`}>{fmt(l.time)}</td>
                <td className={TD}><SeverityBadge severity={l.severity} /></td>
                <td className={`${TD} capitalize`}>{l.type}</td>
                <td className={`${TD} max-w-[220px] truncate`}>{l.actor}</td>
                <td className={`${TD} text-ink`}>{l.message}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-4 py-12 text-center">No events match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Pager page={current} total={list.length} pageSize={PAGE} onChange={setPage} /></div>

      <ConfirmModal open={clearing} onClose={() => setClearing(false)} onConfirm={confirmClear}
        title="CLEAR SECURITY LOG?" confirmLabel="CLEAR LOG" message="All recorded events will be deleted. A new entry will note that the log was cleared." />
    </div>
  );
}

const TABS = [{ key: 'monitor', label: 'SECURITY MONITOR' }, { key: 'log', label: 'EVENT LOG' }];

export default function SecurityLogs() {
  const [tab, setTab] = useState('monitor');
  return (
    <div>
      <PageHead title="SECURITY CENTER" subtitle="Live threat monitoring and the full event log. All data is mock.">
        <div role="tablist" aria-label="Security views" className="flex rounded-md border border-line p-0.5">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`rounded px-4 py-1.5 font-display text-xs tracking-wider transition-colors ${tab === t.key ? 'bg-crimson text-white shadow-glow' : 'text-mute hover:text-ink'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </PageHead>
      {tab === 'monitor' ? <SecurityMonitor /> : <EventLog />}
    </div>
  );
}
