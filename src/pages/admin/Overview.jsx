import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Activity, CalendarCheck, Check, ClipboardCheck, DoorOpen, Gauge, Hourglass, ShieldAlert, Users, X } from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../components/ui/index.js';
import StatCard from '../../components/dashboard/StatCard.jsx';
import Panel from '../../components/dashboard/Panel.jsx';
import ChartTooltip from '../../components/dashboard/ChartTooltip.jsx';
import IconButton from '../../components/admin/IconButton.jsx';
import ReasonModal from '../../components/admin/ReasonModal.jsx';
import { RoleBadge, SeverityBadge } from '../../components/admin/badges.jsx';
import useAdminActions from '../../components/admin/useAdminActions.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { bookingsPerDay, occupancy } from '../../utils/analytics.js';
import { effectiveStatus, endOf, startOf, timeAgo } from '../../utils/bookings.js';
import { firstName } from '../../utils/format.js';
import { fmtDate } from '../../utils/time.js';

const STATUS_COLORS = { available: '#39D98A', maintenance: '#FFB020', unavailable: '#E63946' };

export default function AdminOverview() {
  const { user, directory } = useAuth();
  const { rooms, roomName } = useRooms();
  const { bookings, availability, now } = useBookings();
  const { logs } = useAudit();
  const { settings } = useSettings();
  const actions = useAdminActions();
  const [rejecting, setRejecting] = useState(null);

  const eff = useMemo(() => bookings.map((b) => ({ ...b, eff: effectiveStatus(b, now) })), [bookings, now]);
  const pending = useMemo(() => eff.filter((b) => b.eff === 'pending').sort((a, b) => startOf(a) - startOf(b)), [eff]);
  const active = eff.filter((b) => b.eff === 'approved').length;
  const inUse = eff.filter((b) => b.eff === 'approved' && b.checkedInAt && startOf(b) <= now && now < endOf(b)).length;
  const occ = useMemo(() => occupancy(rooms, availability, now, 7), [rooms, availability, now]);
  const perDay = useMemo(() => bookingsPerDay(bookings, now), [bookings, now]);

  const suspended = directory.filter((u) => u.status !== 'active').length;
  const underMaint = rooms.filter((r) => r.status === 'maintenance').length;
  const stats = [
    { id: 'rooms', label: 'TOTAL ROOMS', value: rooms.length, note: `${underMaint} under maintenance`, fill: 100, icon: DoorOpen, tone: 'crimson' },
    { id: 'users', label: 'TOTAL USERS', value: directory.length, note: `${suspended} suspended`, fill: directory.length ? Math.round(((directory.length - suspended) / directory.length) * 100) : 0, icon: Users, tone: 'ember' },
    { id: 'active', label: 'ACTIVE RESERVATIONS', value: active, note: `${inUse} room${inUse === 1 ? '' : 's'} in use now`, fill: Math.min(100, active * 4), icon: CalendarCheck, tone: 'ok' },
    { id: 'pending', label: 'PENDING APPROVALS', value: pending.length, note: pending.length ? 'Action needed' : 'All clear', fill: Math.min(100, pending.length * 10), icon: Hourglass, tone: 'warn' },
    { id: 'util', label: 'ROOM UTILIZATION', value: occ.overall, suffix: '%', note: 'Next 7 days, timetable + bookings', fill: occ.overall, icon: Gauge, tone: 'crimson' },
  ];

  const statusData = ['available', 'maintenance', 'unavailable'].map((s) => ({
    name: s[0].toUpperCase() + s.slice(1), key: s, value: rooms.filter((r) => r.status === s).length,
  }));

  return (
    <div className="space-y-6">
      <Card variant="glass" hud glow>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <StatusIndicator tone={settings.lockdown ? 'danger' : 'success'} pulse
              label={settings.lockdown ? 'LOCKDOWN ACTIVE // NEW RESERVATIONS PAUSED' : 'ADMIN CLEARANCE VERIFIED // ALL SYSTEMS NOMINAL'}
              className="font-display text-[0.7rem] tracking-[0.14em] sm:text-xs" />
            <h1 className="mt-3 break-words text-3xl sm:text-4xl lg:text-5xl">
              CONTROL CENTER, <span className="text-gradient">{firstName(user.name).toUpperCase()}</span>
            </h1>
            <p className="mt-3 font-display text-xs tracking-[0.2em] text-mute sm:text-sm">MONITOR. APPROVE. SECURE.</p>
          </div>
          <Button to="/admin/approvals" size="lg" icon={ClipboardCheck} className="w-full shadow-glow lg:w-auto">
            REVIEW APPROVALS {pending.length > 0 && `(${pending.length})`}
          </Button>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {stats.map((s, i) => <StatCard key={s.id} {...s} index={i} />)}
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <Panel title="PENDING APPROVALS" icon={Hourglass}
            action={<Link to="/admin/approvals" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">View all <ArrowRight size={13} /></Link>}>
            {pending.length ? (
              <ul className="space-y-3">
                {pending.slice(0, 4).map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-md border border-line bg-panel/60 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                        <span className="font-display text-xs tracking-[0.12em] text-crimson">{b.id}</span>
                        <span className="truncate font-display font-semibold">{roomName(b.roomId)}</span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span>{b.userName}</span><RoleBadge role={directory.find((u) => u.id === b.userId)?.role ?? 'student'} />
                      </p>
                      <p className="mt-1 text-xs text-ink">{fmtDate(b.date)}, {b.start}-{b.end}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <IconButton icon={Check} label={`Approve ${b.id}`} tone="ok" onClick={() => actions.approve(b)} />
                      <IconButton icon={X} label={`Reject ${b.id}`} tone="danger" onClick={() => setRejecting(b)} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm">No pending requests. All clear.</p>
            )}
          </Panel>
        </div>

        <div className="xl:col-span-5">
          <Panel title="ROOM STATUS" icon={DoorOpen} action={<Link to="/admin/rooms" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">Manage <ArrowRight size={13} /></Link>}>
            <div className="relative h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" innerRadius={50} outerRadius={70} paddingAngle={3} stroke="none">
                    {statusData.map((d) => <Cell key={d.key} fill={STATUS_COLORS[d.key]} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip unit=" rooms" />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl font-bold text-ink">{rooms.length}</span>
                <span className="text-[0.65rem] tracking-[0.18em] text-mute">ROOMS</span>
              </div>
            </div>
            <ul className="mt-4 space-y-2">
              {statusData.map((d) => (
                <li key={d.key} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[d.key] }} />{d.name}</span>
                  <span className="text-ink">{d.value}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="xl:col-span-7">
          <Panel title="BOOKING VOLUME // 14 DAYS" icon={Activity}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perDay} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#9297A1', fontSize: 11 }} axisLine={false} tickLine={false} interval={1} />
                  <YAxis tick={{ fill: '#9297A1', fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(230,57,70,0.08)' }} />
                  <Bar dataKey="confirmed" name="Confirmed" stackId="a" fill="#39D98A" />
                  <Bar dataKey="pending" name="Pending" stackId="a" fill="#FFB020" />
                  <Bar dataKey="closed" name="Cancelled / rejected" stackId="a" fill="#E63946" fillOpacity={0.6} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-5">
          <Panel title="RECENT SECURITY EVENTS" icon={ShieldAlert}
            action={<Link to="/admin/logs" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">All logs <ArrowRight size={13} /></Link>}>
            {logs.length ? (
              <ul className="space-y-3">
                {logs.slice(0, 5).map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-ink">{l.message}</p>
                      <p className="truncate text-xs">{l.actor}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <SeverityBadge severity={l.severity} />
                      <span className="text-[0.7rem] text-mute">{timeAgo(l.time, now)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="py-6 text-center text-sm">No events logged.</p>}
          </Panel>
        </div>
      </div>

      <ReasonModal open={!!rejecting} title="REJECT REQUEST?" confirmLabel="REJECT"
        message={rejecting ? `${rejecting.id} from ${rejecting.userName} will be rejected. The reason is shown to the user.` : ''}
        onClose={() => setRejecting(null)}
        onConfirm={(note) => { actions.reject(rejecting, note); setRejecting(null); }} />
    </div>
  );
}
