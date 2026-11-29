import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Building2, CalendarClock, History, LayoutDashboard, LogOut, QrCode, UserRound } from 'lucide-react';
import Logo from '../Logo.jsx';
import { StatusIndicator } from '../ui/index.js';
import useLogout from '../useLogout.js';

export const DASH_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/rooms', label: 'Explore Rooms', icon: Building2 },
  { to: '/dashboard/bookings', label: 'My Bookings', icon: CalendarClock },
  { to: '/dashboard/history', label: 'Booking History', icon: History },
  { to: '/dashboard/qr', label: 'Room Check-in', icon: QrCode },
  { to: '/dashboard/profile', label: 'Profile', icon: UserRound },
];

const DefaultFooter = () => (
  <>
    <p className="hud-label mb-2.5">SYSTEM STATUS</p>
    <div className="space-y-2">
      <StatusIndicator tone="success" pulse label="Campus network online" className="text-xs" />
      <StatusIndicator tone="success" label="Session encrypted" className="text-xs" />
      <StatusIndicator tone="warning" label="Demand: elevated" className="text-xs" />
    </div>
  </>
);

// `layoutKey` keeps the active-pill animation separate between the desktop and mobile copies.
export default function Sidebar({ layoutKey, onNavigate, items = DASH_ITEMS, footer }) {
  const handleLogout = useLogout();

  const base = 'relative flex w-full items-center gap-3 rounded-md px-3.5 py-3 font-display text-sm font-medium tracking-wide transition-colors';

  return (
    <div className="flex h-full flex-col border-r border-white/5 bg-panel/90 backdrop-blur-xl">
      <div className="flex h-16 shrink-0 items-center border-b border-white/5 px-5">
        <Logo />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Sidebar">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) => `${base} ${isActive ? 'text-ink' : 'text-mute hover:bg-white/5 hover:text-ink'}`}
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId={`side-active-${layoutKey}`}
                    className="absolute inset-0 rounded-md border border-crimson/50 bg-crimson-soft shadow-glow"
                  />
                )}
                <item.icon size={18} className={`relative ${isActive ? 'text-crimson' : ''}`} />
                <span className="relative">{item.label}</span>
                {item.badge > 0 && (
                  <span className="relative ml-auto rounded bg-crimson px-1.5 py-0.5 text-[0.7rem] font-bold leading-none text-white shadow-glow">{item.badge}</span>
                )}
              </>
            )}
          </NavLink>
        ))}

        <button onClick={handleLogout} className={`${base} text-mute hover:bg-crimson-soft hover:text-ink`}>
          <LogOut size={18} />
          Logout
        </button>
      </nav>

      <div className="m-3 rounded-md border border-line bg-void/50 p-3.5">{footer ?? <DefaultFooter />}</div>
    </div>
  );
}
