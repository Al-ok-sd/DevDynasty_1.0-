import { useState } from 'react';
import { Database, Settings2, ShieldAlert } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import { Button, ConfirmModal, Switch } from '../../components/ui/index.js';
import { RoleBadge } from '../../components/admin/badges.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

export default function Settings() {
  const { user, resetUsers } = useAuth();
  const { settings, update, resetSettings } = useSettings();
  const { log, resetLogs } = useAudit();
  const { resetDemoData } = useBookings();
  const { resetRooms } = useRooms();
  const { resetAcademic } = useAcademic();
  const { addToast } = useApp();
  const [confirming, setConfirming] = useState(false);

  const change = (key, value, label, severity = 'info') => {
    update({ [key]: value });
    log({ type: 'system', severity, actor: user.email, message: `${label} ${value ? 'enabled' : 'disabled'}` });
    addToast({ title: 'Setting saved', message: `${label} ${value ? 'enabled' : 'disabled'}.`, tone: value && key === 'lockdown' ? 'warning' : 'success' });
  };

  const resetAll = () => {
    resetDemoData();
    resetRooms();
    resetAcademic();
    resetUsers();
    resetSettings();
    resetLogs();
    setConfirming(false);
    addToast({ title: 'Demo data reset', message: 'Bookings, rooms, users, academic schedules, settings and logs were restored.', tone: 'info' });
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHead title="SETTINGS" subtitle="Booking rules and system controls. Changes apply immediately." />

      <Panel title="BOOKING POLICY" icon={Settings2}>
        <div className="divide-y divide-white/5">
          <Switch label="Lockdown mode" description="Pause all new reservations campus-wide. Existing bookings are unaffected." checked={settings.lockdown}
            onChange={(v) => change('lockdown', v, 'Lockdown mode', v ? 'critical' : 'warning')} />
          <Switch label="Require approval for all bookings" description="Every new booking starts as pending, even for rooms that normally confirm instantly." checked={settings.requireApprovalAll}
            onChange={(v) => change('requireApprovalAll', v, 'Approval for all bookings')} />
          <Switch label="Auto-approve teacher bookings" description="Teacher accounts skip the approval queue." checked={settings.autoApproveTeachers}
            onChange={(v) => change('autoApproveTeachers', v, 'Auto-approval for teachers')} />
          <Switch label="Email notifications (mock)" description="Pretend to email admins about new requests. No emails are sent in this demo." checked={settings.emailNotifications}
            onChange={(v) => change('emailNotifications', v, 'Email notifications')} />
        </div>
      </Panel>

      <Panel title="ADMIN ACCOUNT" icon={ShieldAlert}>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="hud-label">Name</dt><dd className="mt-1 text-ink">{user.name}</dd></div>
          <div><dt className="hud-label">Email</dt><dd className="mt-1 break-all text-ink">{user.email}</dd></div>
          <div><dt className="hud-label">Role</dt><dd className="mt-1"><RoleBadge role={user.role} /></dd></div>
        </dl>
      </Panel>

      <Panel title="DEMO DATA" icon={Database}>
        <p className="text-sm">Everything in this prototype is stored in your browser. Reset restores the original mock bookings, rooms, users, settings and security log.</p>
        <Button variant="secondary" className="mt-4" onClick={() => setConfirming(true)}>RESET ALL DEMO DATA</Button>
      </Panel>

      <ConfirmModal open={confirming} onClose={() => setConfirming(false)} onConfirm={resetAll}
        title="RESET ALL DEMO DATA?" confirmLabel="RESET" message="Accounts you registered, rooms you added and every booking change will be lost." />
    </div>
  );
}
