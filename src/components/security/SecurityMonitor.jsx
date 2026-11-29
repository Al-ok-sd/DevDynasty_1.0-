import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Ban, KeyRound, Radar, ScanLine, ShieldAlert, ShieldCheck, TriangleAlert, UserX, LogIn, Crosshair } from 'lucide-react';
import Panel from '../dashboard/Panel.jsx';
import ChartTooltip from '../dashboard/ChartTooltip.jsx';
import CountUp from '../home/CountUp.jsx';
import { SeverityBadge } from '../admin/badges.jsx';
import { Button, Card } from '../ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAudit } from '../../context/AuditContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { LEVELS, authTraffic, hourlyThreats, summarize, threatsByType, topSources } from '../../utils/security.js';
import { timeAgo } from '../../utils/bookings.js';

const axis = { fill: '#9297A1', fontSize: 11 };
const TYPE_COLORS = ['#E63946', '#FF6B35', '#FFB020', '#8f2530'];
const DOT = { critical: 'bg-crimson', warning: 'bg-warn', info: 'bg-ok' };

function SecCard({ label, value, hint, icon: Icon, danger, index }) {
  const hot = danger && value > 0;
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }}>
      <Card variant="glass" hud glow={hot} className="h-full">
        <div className="flex items-start justify-between gap-2">
          <span className="hud-label leading-snug">{label}</span>
          <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
            {hot && <span className="absolute inline-flex h-full w-full animate-warn-pulse rounded-full bg-crimson" />}
            <Icon size={18} className={hot ? 'text-crimson' : 'text-mute'} />
          </span>
        </div>
        <p className={`mt-4 font-display text-4xl font-bold ${hot ? 'text-crimson' : 'text-ink'}`}><CountUp to={value} /></p>
        <p className="mt-1 text-xs">{hint}</p>
      </Card>
    </motion.div>
  );
}

function ActivityList({ items, empty, now }) {
  if (!items.length) return <p className="py-8 text-center text-sm">{empty}</p>;
  return (
    <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
      {items.map((l) => (
        <li key={l.id} className="flex items-start gap-3 rounded-md border border-transparent px-2 py-2.5 transition-colors hover:border-line hover:bg-white/[0.02]">
          <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0">
            {l.severity === 'critical' && <span className="absolute inline-flex h-full w-full animate-warn-pulse rounded-full bg-crimson" />}
            <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${DOT[l.severity] ?? 'bg-mute'}`} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-ink">{l.message}</p>
            <p className="mt-0.5 truncate text-xs">{l.actor}{l.ip ? ` · ${l.ip}` : ''}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            {l.severity !== 'info' && <SeverityBadge severity={l.severity} />}
            <span className="text-[0.7rem] text-mute">{timeAgo(l.time, now)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function SecurityMonitor() {
  const { logs, log } = useAudit();
  const { user } = useAuth();
  const { now } = useBookings();
  const { addToast } = useApp();
  const [progress, setProgress] = useState(null);
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);

  const sum = useMemo(() => summarize(logs, now), [logs, now]);
  const traffic = useMemo(() => authTraffic(logs, now), [logs, now]);
  const byType = useMemo(() => threatsByType(logs), [logs]);
  const hourly = useMemo(() => hourlyThreats(logs, now), [logs, now]);
  const sources = useMemo(() => topSources(logs), [logs]);
  const by = (tag) => logs.filter((l) => l.tag === tag).slice(0, 12);
  const level = LEVELS[sum.level];
  const topAlert = sum.criticalEvents[0];

  const runScan = () => {
    setProgress(0);
    timer.current = setInterval(() => {
      setProgress((p) => {
        if (p === null) return p;
        if (p >= 100) {
          clearInterval(timer.current);
          return null;
        }
        return Math.min(100, p + 5);
      });
    }, 120);
    setTimeout(() => {
      log({ type: 'system', actor: user.email, message: `Security scan completed: threat level ${sum.level}` });
      addToast({ title: 'Security scan complete', message: `Threat level ${sum.level}. ${sum.criticalEvents.length} critical alert(s) in the last 24 hours.`, tone: sum.criticalEvents.length ? 'warning' : 'success' });
    }, 2500);
  };

  return (
    <div className="space-y-6">
      {topAlert ? (
        <div role="alert" className="relative overflow-hidden rounded-lg border border-crimson/70 bg-crimson/10 p-4 shadow-glow-lg sm:p-5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-crimson bg-crimson/20">
              <span className="absolute inline-flex h-full w-full animate-warn-pulse rounded-full bg-crimson/40" />
              <TriangleAlert size={20} className="relative text-crimson" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xs font-semibold tracking-[0.2em] text-crimson">ACTIVE THREAT // {sum.criticalEvents.length} CRITICAL ALERT{sum.criticalEvents.length === 1 ? '' : 'S'} IN 24H</p>
              <p className="mt-1 text-sm text-ink">{topAlert.message}</p>
              <p className="text-xs">{topAlert.actor}{topAlert.ip ? ` · ${topAlert.ip}` : ''} · {timeAgo(topAlert.time, now)}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-ok/40 bg-ok/10 p-4 text-sm text-ink">
          <ShieldCheck size={20} className="text-ok" /> No critical alerts in the last 24 hours.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Card variant="glass" hud glow={sum.level === 'CRITICAL' || sum.level === 'HIGH'} className="h-full">
            <div className="flex items-start justify-between"><span className="hud-label">THREAT LEVEL</span><ShieldAlert size={18} className={level.text} /></div>
            <p className={`mt-4 font-display text-3xl font-bold tracking-wider ${level.text}`} data-testid="threat-level">{sum.level}</p>
            <p className="mt-1 text-xs">{level.hint}</p>
            <div className="mt-3 h-1 overflow-hidden rounded bg-line">
              <motion.div className={`h-full ${sum.level === 'LOW' ? 'bg-ok' : sum.level === 'ELEVATED' ? 'bg-warn' : sum.level === 'HIGH' ? 'bg-ember' : 'bg-crimson'}`}
                initial={{ width: 0 }} animate={{ width: `${Math.min(100, sum.score * 4)}%` }} transition={{ duration: 1.2 }} />
            </div>
          </Card>
        </motion.div>
        <SecCard index={1} label="FAILED LOGINS" value={sum.failed} hint="Last 24 hours" icon={UserX} danger />
        <SecCard index={2} label="UNAUTHORIZED ACCESS" value={sum.unauthorized} hint="Blocked route attempts, 24h" icon={Ban} danger />
        <SecCard index={3} label="SUSPICIOUS BOOKINGS" value={sum.suspicious} hint="Flagged attempts, 24h" icon={Crosshair} danger />
        <SecCard index={4} label="QR ALERTS" value={sum.qrDenied} hint="Denied check-ins, 24h" icon={ScanLine} danger />
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-panel/50 p-4">
        <Button variant="secondary" size="sm" icon={Radar} onClick={runScan} disabled={progress !== null}>
          {progress !== null ? 'SCANNING...' : 'RUN SECURITY SCAN'}
        </Button>
        {progress !== null ? (
          <div className="h-1.5 w-48 overflow-hidden rounded bg-line" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-crimson shadow-[0_0_10px_#E63946] transition-all" style={{ width: `${progress}%` }} />
          </div>
        ) : (
          <p className="text-xs">{sum.logins} successful sign-ins in the last 24 hours. Mock data for demonstration.</p>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <Panel title="AUTHENTICATION TRAFFIC // 7 DAYS" icon={Activity}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={traffic} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(230,57,70,0.08)' }} />
                  <Bar dataKey="logins" name="Successful" fill="#39D98A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="failed" name="Failed" fill="#E63946" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-5">
          <Panel title="THREATS BY TYPE" icon={ShieldAlert}>
            <div className="grid items-center gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={byType} dataKey="value" nameKey="name" innerRadius={45} outerRadius={72} paddingAngle={3} stroke="none">
                      {byType.map((d, i) => <Cell key={d.name} fill={TYPE_COLORS[i % TYPE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip content={<ChartTooltip unit=" events" />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2">
                {byType.map((d, i) => (
                  <li key={d.name} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TYPE_COLORS[i % TYPE_COLORS.length] }} />{d.name}</span>
                    <span className="text-ink">{d.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-7">
          <Panel title="THREAT TIMELINE // 24 HOURS" icon={Radar}>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={hourly} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="threatFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#E63946" stopOpacity={0.55} />
                      <stop offset="100%" stopColor="#E63946" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} interval={3} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#E63946', strokeOpacity: 0.4 }} />
                  <Area type="monotone" dataKey="threats" name="Threat events" stroke="#E63946" strokeWidth={2.5} fill="url(#threatFill)"
                    activeDot={{ r: 5, fill: '#E63946', stroke: '#F5F5F5', strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-5">
          <Panel title="TOP THREAT SOURCES" icon={Crosshair}>
            {sources.length ? (
              <ol className="space-y-3">
                {sources.map((s, i) => (
                  <li key={s.actor} className="flex items-center gap-3 rounded-md border border-line bg-panel/60 p-3">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border font-display text-sm font-bold ${s.critical ? 'border-crimson bg-crimson/20 text-crimson' : 'border-line text-ink'}`}>{i + 1}</span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm text-ink">{s.actor}</p><p className="text-xs">{s.ip ?? 'internal'}</p></div>
                    <span className="font-display text-sm text-ink">{s.count}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="py-6 text-center text-sm">No hostile sources recorded.</p>}
          </Panel>
        </div>

        <div className="xl:col-span-6">
          <Panel title="RECENT LOGIN ACTIVITY" icon={LogIn}>
            <ActivityList items={by('login')} empty="No sign-ins recorded." now={now} />
          </Panel>
        </div>
        <div className="xl:col-span-6">
          <Panel title="FAILED LOGIN ATTEMPTS" icon={UserX}>
            <ActivityList items={by('failed_login')} empty="No failed sign-ins." now={now} />
          </Panel>
        </div>
        <div className="xl:col-span-4">
          <Panel title="QR CHECK-IN LOGS" icon={ScanLine}>
            <ActivityList items={by('qr')} empty="No check-ins yet." now={now} />
          </Panel>
        </div>
        <div className="xl:col-span-4">
          <Panel title="SUSPICIOUS BOOKING ATTEMPTS" icon={Crosshair}>
            <ActivityList items={by('suspicious_booking')} empty="No suspicious bookings." now={now} />
          </Panel>
        </div>
        <div className="xl:col-span-4">
          <Panel title="UNAUTHORIZED ACCESS ATTEMPTS" icon={KeyRound}>
            <ActivityList items={by('unauthorized')} empty="No unauthorized attempts." now={now} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
