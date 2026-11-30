import { Database, Settings2, ShieldAlert } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import { RoleBadge } from '../../components/admin/badges.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export default function Settings() {
  const { user } = useAuth();

  return (
    <div className="max-w-3xl space-y-6">
      <PageHead title="SETTINGS" subtitle="Booking rules are enforced by the API and are not editable from this console." />

      <Panel title="SERVER-MANAGED POLICY" icon={Settings2}>
        <p className="text-sm">Booking availability, approval rules, operating hours, and account security are controlled by the backend deployment. Changes made in this panel would not be authoritative, so policy editing is intentionally unavailable here.</p>
      </Panel>

      <Panel title="ADMIN ACCOUNT" icon={ShieldAlert}>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="hud-label">Name</dt><dd className="mt-1 text-ink">{user.name}</dd></div>
          <div><dt className="hud-label">Email</dt><dd className="mt-1 break-all text-ink">{user.email}</dd></div>
          <div><dt className="hud-label">Role</dt><dd className="mt-1"><RoleBadge role={user.role} /></dd></div>
        </dl>
      </Panel>

      <Panel title="ACADEMIC SCHEDULES" icon={Database}>
        <p className="text-sm">Academic schedules are stored by the backend and active classes reserve rooms against booking requests. Manage semesters, schedules, and individual classes in Academic Scheduling.</p>
      </Panel>
    </div>
  );
}
