import { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Pager from '../../components/admin/Pager.jsx';
import { SeverityBadge } from '../../components/admin/badges.jsx';
import { TD, TH, TR } from '../../components/admin/table.js';
import { Button, Input, Select } from '../../components/ui/index.js';
import { getSecurityLogs } from '../../api/admin.js';

const LIMIT = 25;
const STATUS_OPTIONS = [
  { value: 'all', label: 'All outcomes' },
  { value: 'success', label: 'Success' },
  { value: 'warning', label: 'Warning' },
  { value: 'failure', label: 'Failure' },
];
const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All categories' },
  ...['login_success', 'login_failed', 'booking', 'qr', 'unauthorized', 'account', 'admin'].map((value) => ({
    value,
    label: value.replace(/_/g, ' '),
  })),
];
const fmt = (date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const severity = (status) => status === 'failure' ? 'critical' : status === 'warning' ? 'warning' : 'info';

export default function SecurityLogs() {
  const [filters, setFilters] = useState({ q: '', status: 'all', category: 'all', page: 1 });
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getSecurityLogs({
      page: filters.page,
      limit: LIMIT,
      order: 'desc',
      ...(filters.status !== 'all' && { status: filters.status }),
      ...(filters.category !== 'all' && { category: filters.category }),
    })
      .then((result) => { if (active) setResponse(result); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters.page, filters.status, filters.category]);

  const logs = response?.logs ?? [];
  const filteredLogs = useMemo(() => {
    const text = filters.q.trim().toLowerCase();
    return logs.filter((log) => !text || [
      log.action,
      log.description,
      log.user?.email,
      log.ipAddress,
    ].some((value) => value?.toLowerCase().includes(text)));
  }, [logs, filters.q]);

  const setFilter = (key) => (event) => {
    setFilters((current) => ({ ...current, [key]: event.target.value, page: 1 }));
  };

  const exportCsv = () => {
    const rows = [
      ['time', 'status', 'action', 'user', 'ip', 'description'],
      ...filteredLogs.map((log) => [log.createdAt, log.status, log.action, log.user?.email ?? log.userId ?? '', log.ipAddress ?? '', log.description]),
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'campusspace-security-log.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const summary = response?.summary;
  return (
    <div>
      <PageHead title="SECURITY CENTER" subtitle="Append-only security events recorded by the backend. Filters and totals are server-backed.">
        <Button variant="secondary" icon={Download} onClick={exportCsv} disabled={!filteredLogs.length}>EXPORT CURRENT PAGE</Button>
      </PageHead>

      {summary && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ['Successful logins', summary.successfulLogins],
            ['Failed logins', summary.failedLogins],
            ['Booking events', summary.bookingActivities],
            ['QR attempts', summary.qrVerificationAttempts],
            ['Unauthorized attempts', summary.unauthorizedAccessAttempts],
          ].map(([label, count]) => (
            <div key={label} className="surface p-4"><p className="text-xs">{label}</p><p className="mt-2 font-display text-2xl text-ink">{count}</p></div>
          ))}
        </div>
      )}

      {error && <p role="alert" className="mb-4 rounded-md border border-crimson/40 bg-crimson/10 p-3 text-sm text-ink">Could not load security events: {error}</p>}

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Input label="Search current page" icon={Search} placeholder="Action, user, IP or description" value={filters.q} onChange={setFilter('q')} />
        <Select label="Outcome" options={STATUS_OPTIONS} value={filters.status} onChange={setFilter('status')} />
        <Select label="Category" options={CATEGORY_OPTIONS} value={filters.category} onChange={setFilter('category')} />
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead><tr>{['Time', 'Outcome', 'Action', 'User / IP', 'Event'].map((heading) => <th key={heading} className={TH}>{heading}</th>)}</tr></thead>
          <tbody>
            {filteredLogs.map((log) => (
              <tr key={log.id} className={TR}>
                <td className={`${TD} whitespace-nowrap`}>{fmt(log.createdAt)}</td>
                <td className={TD}><SeverityBadge severity={severity(log.status)} /></td>
                <td className={`${TD} whitespace-nowrap`}>{log.action.replace(/_/g, ' ')}</td>
                <td className={`${TD} max-w-[220px] truncate`}>{log.user?.email ?? log.ipAddress ?? 'System'}</td>
                <td className={`${TD} text-ink`}>{log.description}</td>
              </tr>
            ))}
            {!loading && !filteredLogs.length && <tr><td colSpan={5} className="px-4 py-12 text-center">No security events match these filters.</td></tr>}
            {loading && <tr><td colSpan={5} className="px-4 py-12 text-center">Loading security events...</td></tr>}
          </tbody>
        </table>
      </div>
      {response?.pagination && (
        <div className="mt-4"><Pager page={response.pagination.page} total={response.pagination.total} pageSize={response.pagination.limit}
          onChange={(page) => setFilters((current) => ({ ...current, page }))} /></div>
      )}
    </div>
  );
}
