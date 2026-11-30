import { useMemo, useState } from 'react';
import { Search, ShieldCheck, ShieldOff } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Pager from '../../components/admin/Pager.jsx';
import { RoleBadge, UserStatusBadge } from '../../components/admin/badges.jsx';
import { SELECT_SM, TD, TH, TR } from '../../components/admin/table.js';
import { Button, ConfirmModal, Input, Select } from '../../components/ui/index.js';
import { ROLE_LABELS } from '../../data/authData.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';

const PAGE = 8;
const ROLE_OPTS = [{ value: 'all', label: 'All roles' }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))];
const STATUS_OPTS = [{ value: 'all', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }];

export default function Users() {
  const { user, directory, setUserStatus, setUserRole } = useAuth();
  const { bookings } = useBookings();
  const { addToast } = useApp();
  const [f, setF] = useState({ q: '', role: 'all', status: 'all' });
  const [page, setPage] = useState(1);
  const [suspending, setSuspending] = useState(null);
  const [roleChange, setRoleChange] = useState(null);
  const [updating, setUpdating] = useState(false);

  const counts = useMemo(() => {
    const m = new Map();
    bookings.forEach((b) => m.set(b.userId, (m.get(b.userId) ?? 0) + 1));
    return m;
  }, [bookings]);

  const set = (k) => (e) => { setF((s) => ({ ...s, [k]: e.target.value })); setPage(1); };
  const list = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    return directory.filter((u) =>
      (f.role === 'all' || u.role === f.role) &&
      (f.status === 'all' || u.status === f.status) &&
      (!s || [u.name, u.email, u.studentId].some((v) => v.toLowerCase().includes(s)))
    );
  }, [directory, f]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const current = Math.min(page, pages);
  const rows = list.slice((current - 1) * PAGE, current * PAGE);
  const suspendedCount = directory.filter((u) => u.status !== 'active').length;

  const change = async (target, status) => {
    setUpdating(true);
    const result = await setUserStatus(target.id, status);
    setUpdating(false);
    if (!result.ok) {
      addToast({ title: 'Account status update failed', message: result.error, tone: 'danger' });
      return false;
    }
    addToast({ title: status === 'active' ? 'Account reactivated' : 'Account suspended', message: result.message || `${target.name} ${status === 'active' ? 'can sign in again' : 'can no longer sign in'}.`, tone: status === 'active' ? 'success' : 'warning' });
    return true;
  };

  const changeRole = async () => {
    if (!roleChange) return false;
    setUpdating(true);
    const result = await setUserRole(roleChange.target.id, roleChange.role, 'Assigned through admin user management');
    setUpdating(false);
    if (!result.ok) {
      addToast({ title: 'Account role update failed', message: result.error, tone: 'danger' });
      return false;
    }
    addToast({
      title: 'Account role updated',
      message: `${roleChange.target.name} is now ${ROLE_LABELS[roleChange.role]}.`,
      tone: roleChange.role === 'admin' ? 'warning' : 'success',
    });
    return true;
  };

  return (
    <div>
      <PageHead title="USERS" subtitle={`${directory.length} registered accounts, ${suspendedCount} suspended. Use the role menu to assign account access.`} />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Input label="Search" icon={Search} placeholder="Name, email or ID" value={f.q} onChange={set('q')} />
        <Select label="Role" options={ROLE_OPTS} value={f.role} onChange={set('role')} />
        <Select label="Status" options={STATUS_OPTS} value={f.status} onChange={set('status')} />
      </div>

      <div className="surface overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead>
            <tr>{['User', 'ID', 'Role', 'Status', 'Joined', 'Bookings', 'Account'].map((h) => <th key={h} className={TH}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const locked = u.role === 'admin' || u.id === user.id;
              return (
                <tr key={u.id} className={TR}>
                  <td className={TD}><p className="font-display font-semibold text-ink">{u.name}</p><p className="text-xs">{u.email}</p></td>
                  <td className={TD}>{u.studentId}</td>
                  <td className={TD}>
                    <div className="space-y-2">
                      <RoleBadge role={u.role} />
                      {!locked && (
                        <Select
                          aria-label={`Change role for ${u.name}`}
                          className="min-w-[150px]"
                          disabled={updating}
                          options={Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))}
                          value={u.role}
                          onChange={(event) => {
                            if (event.target.value !== u.role) setRoleChange({ target: u, role: event.target.value });
                          }}
                        />
                      )}
                    </div>
                  </td>
                  <td className={TD}><UserStatusBadge status={u.status} /></td>
                  <td className={`${TD} whitespace-nowrap`}>{new Date(u.joinedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td className={TD}>{counts.get(u.id) ?? 0}</td>
                  <td className={TD}>
                    {locked ? (
                      <span className="text-xs text-mute">Protected</span>
                    ) : u.status === 'active' ? (
                      <Button variant="secondary" size="sm" icon={ShieldOff} disabled={updating} onClick={() => setSuspending(u)}>Suspend</Button>
                    ) : (
                      <Button variant="secondary" size="sm" icon={ShieldCheck} disabled={updating} onClick={() => change(u, 'active')}>Reactivate</Button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={7} className="px-4 py-12 text-center">No users match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Pager page={current} total={list.length} pageSize={PAGE} onChange={setPage} /></div>

      <ConfirmModal open={!!suspending} onClose={() => setSuspending(null)}
        onConfirm={async () => { if (await change(suspending, 'suspended')) setSuspending(null); }}
        title="SUSPEND ACCOUNT?" confirmLabel="SUSPEND" cancelLabel="CANCEL"
        message={suspending ? `${suspending.name} will be blocked from signing in. Their existing bookings are not cancelled.` : ''} />
      <ConfirmModal open={!!roleChange} onClose={() => setRoleChange(null)}
        onConfirm={async () => { if (await changeRole()) setRoleChange(null); }}
        title={roleChange ? `ASSIGN ${ROLE_LABELS[roleChange.role].toUpperCase()} ROLE?` : 'CHANGE USER ROLE?'}
        confirmLabel="ASSIGN ROLE" cancelLabel="CANCEL"
        message={roleChange
          ? `${roleChange.target.name} will be assigned ${ROLE_LABELS[roleChange.role]} access. Administrator access should be granted only to trusted staff.`
          : ''} />
    </div>
  );
}
