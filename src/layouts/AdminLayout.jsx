import { useMemo } from 'react';
import { BarChart3, CalendarRange, ClipboardCheck, DoorOpen, GraduationCap, LayoutDashboard, Settings, ShieldAlert, Users } from 'lucide-react';
import Shell from './Shell.jsx';
import { StatusIndicator } from '../components/ui/index.js';
import { useBookings } from '../context/BookingContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { effectiveStatus } from '../utils/bookings.js';

export const ADMIN_TITLES = {
  '/admin': 'OVERVIEW',
  '/admin/rooms': 'MANAGE ROOMS',
  '/admin/bookings': 'ALL BOOKINGS',
  '/admin/academic': 'ACADEMIC SCHEDULING',
  '/admin/approvals': 'APPROVAL REQUESTS',
  '/admin/users': 'USERS',
  '/admin/analytics': 'ROOM ANALYTICS',
  '/admin/logs': 'SECURITY CENTER',
  '/admin/settings': 'SETTINGS',
};

export default function AdminLayout() {
  const { bookings, now } = useBookings();
  const { settings } = useSettings();
  const pending = useMemo(() => bookings.filter((b) => effectiveStatus(b, now) === 'pending').length, [bookings, now]);

  const items = [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/rooms', label: 'Manage Rooms', icon: DoorOpen },
    { to: '/admin/bookings', label: 'All Bookings', icon: CalendarRange },
    { to: '/admin/academic', label: 'Academic Scheduling', icon: GraduationCap },
    { to: '/admin/approvals', label: 'Approval Requests', icon: ClipboardCheck, badge: pending },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/analytics', label: 'Room Analytics', icon: BarChart3 },
    { to: '/admin/logs', label: 'Security Logs', icon: ShieldAlert },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  const footer = (
    <>
      <p className="hud-label mb-2.5">SYSTEM STATUS</p>
      <div className="space-y-2">
        <StatusIndicator tone="success" pulse label="Campus network online" className="text-xs" />
        <StatusIndicator tone={settings.lockdown ? 'danger' : 'success'} pulse={settings.lockdown} label={settings.lockdown ? 'LOCKDOWN ACTIVE' : 'Lockdown: off'} className="text-xs" />
        <StatusIndicator tone={pending ? 'warning' : 'success'} label={`${pending} pending approval${pending === 1 ? '' : 's'}`} className="text-xs" />
      </div>
    </>
  );

  return <Shell items={items} titles={ADMIN_TITLES} section="ADMIN CONSOLE" footer={footer} />;
}
