import { useState } from 'react';
import { Database, Settings2, ShieldAlert } from 'lucide-react';
import PageHead from '../../components/admin/PageHead.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import { Button, ConfirmModal, Switch } from '../../components/ui/index.js';
import { RoleBadge } from '../../components/admin/badges.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

export default function Settings() {
  const { user } = useAuth();
  const { settings, update, resetSettings } = useSettings();
  const { log, resetLogs } = useAudit();
  const { resetAcademic } = useAcademic();
  const { addToast } = useApp();
  const [confirming, setConfirming] = useState(false);

  const change = (key, value, label, severity = 'info') => {
    update({ [key]: value });
    log({ type: 'system', severity, actor: user.email, message: `${label} ${value ? 'enabled' : 'disabled'}` });
    addToast({ title: 'Setting saved', message: `${label} ${value ? 'enabled' : 'disabled'}.`, tone: value && key === 'lockdown' ? 'warning' : 'success' });
  };

  const resetAll = () => {
    resetAcademic();
    resetSettings();
    resetLogs();
    setConfirming(false);
    addToast({ title: 'Local preview data reset', message: "Only this browser's preview settings, academic schedules, and local activity log were reset. Server data was unchanged.", tone: 'info' });
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageHead title="SETTINGS" subtitle="Browser-local preview controls only; these settings do not change server booking policy." />

      <Panel title="LOCAL PREVIEW SETTINGS" icon={Settings2}>
        <div className="divide-y divide-white/5">
          <Switch label="Lockdown preview" description="Preview-only flag; it does not prevent reservations through the server API." checked={settings.lockdown}
            onChange={(v) => change('lockdown', v, 'Lockdown mode', v ? 'critical' : 'warning')} />
          <Switch label="Require approval preview" description="Preview-only flag; actual approval rules are enforced by the server." checked={settings.requireApprovalAll}
            onChange={(v) => change('requireApprovalAll', v, 'Approval for all bookings')} />
          <Switch label="Auto-approve teacher preview" description="Preview-only flag; actual approval rules are configured on the server." checked={settings.autoApproveTeachers}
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

      <Panel title="LOCAL PREVIEW DATA" icon={Database}>
        <p className="text-sm">Reset affects only browser-local academic schedules, preview settings, and local activity entries. Server accounts, rooms, bookings, and security records are not changed.</p>
        <Button variant="secondary" className="mt-4" onClick={() => setConfirming(true)}>RESET LOCAL PREVIEW DATA</Button>
      </Panel>

      <ConfirmModal open={confirming} onClose={() => setConfirming(false)} onConfirm={resetAll}
        title="RESET LOCAL PREVIEW DATA?" confirmLabel="RESET" message="Only this browser's academic schedules, preview settings, and local activity log will be reset. Server data is untouched." />
    </div>
  );
}
