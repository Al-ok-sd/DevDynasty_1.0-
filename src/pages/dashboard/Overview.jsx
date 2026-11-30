import { useMemo } from 'react';
import { CalendarCheck, CalendarClock, CheckCircle2, XCircle, Zap } from 'lucide-react';
import { Button, Card, StatusIndicator } from '../../components/ui/index.js';
import StatCard from '../../components/dashboard/StatCard.jsx';
import UpcomingReservations from '../../components/dashboard/UpcomingReservations.jsx';
import AvailabilityOverview from '../../components/dashboard/AvailabilityOverview.jsx';
import ActivityChart from '../../components/dashboard/ActivityChart.jsx';
import ActivityFeed from '../../components/dashboard/ActivityFeed.jsx';
import RecentRooms from '../../components/dashboard/RecentRooms.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLE_LABELS } from '../../data/authData.js';
import { useBookings } from '../../context/BookingContext.jsx';
import { buildStats } from '../../utils/bookings.js';

const ICONS = { total: CalendarCheck, upcoming: CalendarClock, completed: CheckCircle2, cancelled: XCircle };
import { firstName } from '../../utils/format.js';

export default function Overview() {
  const { user } = useAuth();
  const { myBookings, now } = useBookings();
  const stats = useMemo(() => buildStats(myBookings, now), [myBookings, now]);
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <Card variant="glass" hud glow>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <StatusIndicator
              tone="success"
              pulse
              label={`OPERATIVE VERIFIED // ${ROLE_LABELS[user.role].toUpperCase()} // ${today.toUpperCase()}`}
              className="font-display text-[0.7rem] tracking-[0.14em] sm:text-xs"
            />
            <h1 className="mt-3 break-words text-3xl sm:text-4xl lg:text-5xl">
              WELCOME BACK, <span className="text-gradient">{firstName(user.name).toUpperCase()}</span>
            </h1>
            <p className="mt-3 font-display text-xs tracking-[0.2em] text-mute sm:text-sm">
              YOUR CAMPUS. YOUR SPACE. YOUR CONTROL.
            </p>
          </div>
          <Button to="/booking" size="lg" icon={Zap} className="w-full shadow-glow lg:w-auto">
            QUICK BOOK A ROOM
          </Button>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s, i) => (
          <StatCard key={s.id} {...s} icon={ICONS[s.id]} index={i} />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7"><UpcomingReservations /></div>
        <div className="xl:col-span-5"><AvailabilityOverview /></div>
        <div className="xl:col-span-7"><ActivityChart /></div>
        <div className="xl:col-span-5"><ActivityFeed /></div>
      </div>

      <RecentRooms />
    </div>
  );
}
