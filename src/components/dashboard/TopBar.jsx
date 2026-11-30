import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Badge, StatusIndicator } from '../ui/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLE_LABELS } from '../../data/authData.js';
import { initials } from '../../utils/format.js';

export const DASH_TITLES = {
  '/dashboard': 'OVERVIEW',
  '/dashboard/bookings': 'MY BOOKINGS',
  '/dashboard/history': 'BOOKING HISTORY',
  '/dashboard/qr': 'ROOM CHECK-IN',
  '/dashboard/profile': 'PROFILE',
  '/dashboard/academic': 'MY ACADEMIC SCHEDULE',
};

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="font-display text-sm tabular-nums text-ink">{now.toLocaleTimeString('en-GB', { hour12: false })}</span>;
}

export default function TopBar({ onMenu, titles = DASH_TITLES, section = 'COMMAND CENTER' }) {
  const { user } = useAuth();
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/5 bg-void/70 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onMenu} aria-label="Open menu" className="rounded-md p-2 text-ink hover:bg-white/5 lg:hidden">
          <Menu size={22} />
        </button>
        <p className="truncate font-display text-xs tracking-[0.2em] text-mute sm:text-sm">
          {section} <span className="text-crimson">/</span> <span className="text-ink">{titles[pathname] ?? (pathname.startsWith('/checkin') ? 'CHECK-IN' : 'DASHBOARD')}</span>
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-5">
        <div className="hidden items-center gap-5 md:flex">
          <StatusIndicator tone="success" pulse label="NETWORK ONLINE" className="font-display text-xs tracking-[0.14em]" />
          <Clock />
        </div>
        {user && (
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-crimson/50 bg-crimson-soft font-display text-sm font-bold text-ink">
              {initials(user.name)}
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block max-w-[10rem] truncate text-sm text-ink">{user.name}</span>
              <Badge tone="danger" className="mt-0.5 !py-0 text-[0.65rem]">{ROLE_LABELS[user.role]}</Badge>
            </span>
          </div>
        )}
      </div>
    </header>
  );
}
