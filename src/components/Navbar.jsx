import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, Menu, X } from 'lucide-react';
import Logo from './Logo.jsx';
import { Badge, Button } from './ui/index.js';
import { NAV_LINKS, NAV_CTA } from '../data/siteData.js';
import { ROLE_HOME, ROLE_LABELS } from '../data/authData.js';
import { useAuth } from '../context/AuthContext.jsx';
import useLogout from './useLogout.js';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { user } = useAuth();
  const handleLogout = useLogout();

  useEffect(() => setOpen(false), [pathname]);

  // Signed-out: Login stays. Signed-in: swap Login for the role's console link.
  const links = user
    ? [
        ...NAV_LINKS.filter((l) => l.to !== '/login'),
        user.role === 'admin' ? { to: '/admin', label: 'Admin' } : { to: '/dashboard', label: 'Dashboard' },
      ]
    : NAV_LINKS;

  const linkCls = ({ isActive }) =>
    `relative px-3.5 py-2 font-display text-sm font-medium tracking-wide transition-colors ${
      isActive ? 'text-ink' : 'text-mute hover:text-ink'
    }`;

  const accountArea = user ? (
    <>
      <div className="mr-1 hidden items-center gap-2.5 xl:flex">
        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-crimson/50 bg-crimson-soft font-display text-xs font-bold text-ink">
          {user.name.replace(/^(Dr|Mr|Ms|Mrs)\.?\s+/i, '').charAt(0).toUpperCase()}
        </span>
        <span className="leading-tight">
          <span className="block max-w-[9rem] truncate text-sm text-ink">{user.name}</span>
          <span className="block text-[0.7rem] text-mute">{ROLE_LABELS[user.role]}</span>
        </span>
      </div>
      <Button variant="secondary" size="sm" icon={LogOut} onClick={handleLogout}>Logout</Button>
    </>
  ) : (
    <Button to={NAV_CTA.to} size="sm">{NAV_CTA.label}</Button>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-void/70 backdrop-blur-xl">
      <div className="container-x flex h-[72px] items-center justify-between">
        <Logo />

        <div className="hidden items-center gap-2 lg:flex">
          <nav className="flex items-center" aria-label="Primary">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={linkCls}>
                {({ isActive }) => (
                  <>
                    {l.label}
                    {isActive && (
                      <motion.span
                        layoutId="nav-active"
                        className="absolute inset-x-3.5 -bottom-[13px] h-[2px] bg-crimson shadow-[0_0_10px_#E63946]"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="ml-3 flex items-center gap-3">{accountArea}</div>
        </div>

        <button
          className="rounded-md p-2 text-ink hover:bg-white/5 lg:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle menu"
          aria-expanded={open}
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-white/5 bg-panel/95 lg:hidden"
            aria-label="Mobile"
          >
            <div className="container-x flex flex-col gap-1 py-4">
              {user && (
                <div className="mb-2 flex items-center justify-between rounded-md bg-white/5 px-3 py-3">
                  <span className="truncate text-sm text-ink">{user.name}</span>
                  <Badge tone="danger">{ROLE_LABELS[user.role]}</Badge>
                </div>
              )}
              {links.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.end}
                  className={({ isActive }) =>
                    `rounded-md px-3 py-3 font-display font-medium ${isActive ? 'bg-crimson-soft text-ink' : 'text-mute'}`
                  }
                >
                  {l.label}
                </NavLink>
              ))}
              {user ? (
                <Button variant="secondary" icon={LogOut} onClick={handleLogout} className="mt-3 w-full">Logout</Button>
              ) : (
                <Button to={NAV_CTA.to} className="mt-3 w-full">{NAV_CTA.label}</Button>
              )}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
