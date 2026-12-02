import { useEffect, useMemo, useState } from 'react';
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
import { getDashboard, getSecurityLogs } from '../../api/admin.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { bookingsPerDay } from '../../utils/analytics.js';
import { effectiveStatus, startOf, timeAgo } from '../../utils/bookings.js';
import { firstName } from '../../utils/format.js';
import { fmtDate } from '../../utils/time.js';

const STATUS_COLORS = { available: '#39D98A', maintenance: '#FFB020', inactive: '#E63946' };

export default function AdminOverview() {
  const { user, directory } = useAuth();
  const { roomName } = useRooms();
  const { bookings, now, loading: bookingsLoading, error: bookingsError } = useBookings();
  const actions = useAdminActions();
  const [rejecting, setRejecting] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [dashboardRequest, setDashboardRequest] = useState(0);
  const [securityLogs, setSecurityLogs] = useState([]);
  const [securityLoading, setSecurityLoading] = useState(true);
  const [securityError, setSecurityError] = useState('');
  const [securityRequest, setSecurityRequest] = useState(0);

  useEffect(() => {
    let active = true;
    setDashboardLoading(true);
    setDashboardError('');
    getDashboard({ days: 14 })
      .then((result) => { if (active) setDashboard(result); })
      .catch((error) => { if (active) setDashboardError(error.message); })
      .finally(() => { if (active) setDashboardLoading(false); });
    return () => { active = false; };
  }, [dashboardRequest]);

  useEffect(() => {
    let active = true;
    setSecurityLoading(true);
    setSecurityError('');
    getSecurityLogs({ page: 1, limit: 5, order: 'desc' })
      .then((result) => { if (active) setSecurityLogs(result.logs); })
      .catch((error) => { if (active) setSecurityError(error.message); })
      .finally(() => { if (active) setSecurityLoading(false); });
    return () => { active = false; };
  }, [securityRequest]);

  const eff = useMemo(() => bookings.map((b) => ({ ...b, eff: effectiveStatus(b, now) })), [bookings, now]);
  const pending = useMemo(() => eff.filter((b) => b.eff === 'pending').sort((a, b) => startOf(a) - startOf(b)), [eff]);
  const perDay = useMemo(() => bookingsPerDay(bookings, now), [bookings, now]);

  const totals = dashboard?.totals;
  const roomStatuses = dashboard?.breakdown.roomsByStatus ?? {};
  const stats = [
    { id: 'rooms', label: 'TOTAL ROOMS', value: totals?.rooms ?? '—', note: dashboard ? `${roomStatuses.maintenance ?? 0} under maintenance` : dashboardError ? 'Server data unavailable' : 'Loading server metrics', fill: totals?.rooms ? (totals.availableRooms / totals.rooms) * 100 : undefined, icon: DoorOpen, tone: 'crimson' },
    { id: 'users', label: 'TOTAL USERS', value: totals?.users ?? '—', note: 'Registered accounts', icon: Users, tone: 'ember' },
    { id: 'active', label: 'ACTIVE RESERVATIONS', value: totals?.activeBookings ?? '—', note: 'Upcoming or in-progress bookings', icon: CalendarCheck, tone: 'ok' },
    { id: 'pending', label: 'PENDING APPROVALS', value: totals?.pendingApprovals ?? '—', note: 'Server-reported pending requests', icon: Hourglass, tone: 'warn' },
    { id: 'util', label: 'ROOM UTILIZATION', value: dashboard?.utilization.period.percentage ?? '—', suffix: '%', note: dashboard ? `${dashboard.utilization.period.days}-day server calculation` : 'Server data unavailable', fill: dashboard?.utilization.period.percentage, icon: Gauge, tone: 'crimson' },
  ];

  const statusData = ['available', 'maintenance', 'inactive'].map((s) => ({
    name: s === 'inactive' ? 'Unavailable' : s[0].toUpperCase() + s.slice(1), key: s, value: roomStatuses[s] ?? 0,
  }));

  return (
    <div className="space-y-6">
      <Card variant="glass" hud glow>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <StatusIndicator tone={dashboardError ? 'danger' : dashboardLoading ? 'warning' : 'success'} pulse={dashboardLoading}
              label={dashboardError ? 'SERVER DATA UNAVAILABLE' : dashboard ? 'SERVER DATA CONNECTED' : 'CHECKING SERVER DATA'}
              className="font-display text-[0.7rem] tracking-[0.14em] sm:text-xs" />
            <h1 className="mt-3 break-words text-3xl sm:text-4xl lg:text-5xl">
              CONTROL CENTER, <span className="text-gradient">{firstName(user.name).toUpperCase()}</span>
            </h1>
            <p className="mt-3 font-display text-xs tracking-[0.2em] text-mute sm:text-sm">SERVER-BACKED ROOM AND BOOKING OPERATIONS</p>
            {dashboardError && <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 text-sm text-crimson">
              <span>Dashboard data could not be loaded: {dashboardError}</span>
              <Button variant="secondary" size="sm" onClick={() => setDashboardRequest((request) => request + 1)}>Retry</Button>
            </div>}
          </div>
          <Button to="/admin/approvals" size="lg" icon={ClipboardCheck} className="w-full shadow-glow lg:w-auto">
            REVIEW APPROVALS {(totals?.pendingApprovals ?? 0) > 0 && `(${totals.pendingApprovals})`}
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
            {bookingsError ? (
              <p role="alert" className="py-8 text-center text-sm">Booking requests could not be loaded: {bookingsError}</p>
            ) : bookingsLoading ? (
              <p role="status" className="py-8 text-center text-sm">Loading booking requests…</p>
            ) : pending.length ? (
              <ul className="space-y-3">
                {pending.slice(0, 4).map((b) => (
                  <li key={b.id} className="flex items-center gap-3 rounded-md border border-line bg-panel/60 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                        <span className="font-display text-xs tracking-[0.12em] text-crimson">{b.bookingId || b.id}</span>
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
            {dashboardError ? (
              <p role="alert" className="py-8 text-center text-sm">Room status unavailable: {dashboardError}</p>
            ) : !dashboard ? (
              <p role="status" className="py-8 text-center text-sm">Loading server metrics…</p>
            ) : (
            <>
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
                <span className="font-display text-3xl font-bold text-ink">{totals.rooms}</span>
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
            </>
            )}
          </Panel>
        </div>

        <div className="xl:col-span-7">
          <Panel title="BOOKING VOLUME // 14 DAYS" icon={Activity}>
            {bookingsError ? (
              <p role="alert" className="py-8 text-center text-sm">Booking metrics unavailable: {bookingsError}</p>
            ) : bookingsLoading ? (
              <p role="status" className="py-8 text-center text-sm">Loading booking metrics…</p>
            ) : <div className="h-64">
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
            </div>}
          </Panel>
        </div>

        <div className="xl:col-span-5">
          <Panel title="RECENT SECURITY EVENTS" icon={ShieldAlert}
            action={<Link to="/admin/logs" className="flex items-center gap-1 text-xs text-mute transition-colors hover:text-crimson">All logs <ArrowRight size={13} /></Link>}>
            {securityError ? (
              <div role="alert" className="space-y-3 py-6 text-center text-sm">
                <p>Security events could not be loaded: {securityError}</p>
                <Button variant="secondary" size="sm" onClick={() => setSecurityRequest((request) => request + 1)}>Retry</Button>
              </div>
            ) : securityLoading ? (
              <p role="status" className="py-8 text-center text-sm">Loading security events…</p>
            ) : securityLogs.length ? (
              <ul className="space-y-3">
                {securityLogs.map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-ink">{l.description}</p>
                      <p className="truncate text-xs">{l.user?.email ?? l.ipAddress ?? 'System'}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <SeverityBadge severity={l.status === 'failure' ? 'critical' : l.status === 'warning' ? 'warning' : 'info'} />
                      <span className="text-[0.7rem] text-mute">{timeAgo(l.createdAt, now)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="py-6 text-center text-sm">No server events logged.</p>}
          </Panel>
        </div>
      </div>

      <ReasonModal open={!!rejecting} title="REJECT REQUEST?" confirmLabel="REJECT"
        message={rejecting ? `${rejecting.bookingId || rejecting.id} from ${rejecting.userName} will be rejected. The reason is shown to the user.` : ''}
        onClose={() => setRejecting(null)}
        onConfirm={(note) => actions.reject(rejecting, note)} />
    </div>
  );
}
