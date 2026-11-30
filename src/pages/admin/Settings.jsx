import { useState } from 'react';
import { Database, Settings2, ShieldAlert } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import { Button, ConfirmModal } from '../../components/ui/index.js';
import { RoleBadge } from '../../components/admin/badges.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAcademic } from '../../context/AcademicContext.jsx';

export default function Settings() {
  const { user } = useAuth();
  const { resetAcademic } = useAcademic();
  const { addToast } = useApp();
  const [confirming, setConfirming] = useState(false);

  const resetAll = () => {
    resetAcademic();
    setConfirming(false);
    addToast({ title: 'Local academic preview reset', message: 'Only this browser’s academic preview data was restored. Server bookings and policy were unchanged.', tone: 'info' });
  };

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

      <Panel title="LOCAL ACADEMIC PREVIEW" icon={Database}>
        <p className="text-sm">Academic schedules are stored in this browser only and do not reserve rooms through the API. Reset restores the sample schedule on this device; server accounts, rooms, bookings, and security records are unchanged.</p>
        <Button variant="secondary" className="mt-4" onClick={() => setConfirming(true)}>RESTORE LOCAL SAMPLE SCHEDULE</Button>
      </Panel>

      <ConfirmModal open={confirming} onClose={() => setConfirming(false)} onConfirm={resetAll}
        title="RESTORE SAMPLE SCHEDULE?" confirmLabel="RESTORE" message="Only this browser's academic schedule preview will be replaced with sample data. Server data is untouched." />
    </div>
  );
}
