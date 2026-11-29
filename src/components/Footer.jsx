import { Link } from 'react-router-dom';
import { BRAND, NAV_LINKS, NAV_CTA } from '../data/siteData.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Footer() {
  const { user } = useAuth();
  const links = [...NAV_LINKS.slice(1), NAV_CTA].filter((l) => !user || (l.to !== '/login' && l.to !== '/register'));
  return (
    <footer className="mt-16 border-t border-white/5 bg-void/70">
      <div className="divider-hud" />
      <div className="container-x flex flex-col justify-between gap-8 py-10 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xl font-bold tracking-[0.18em] text-ink">PRESIDENCY UNIVERSITY</p>
          <p className="mt-2 font-display text-sm tracking-[0.2em] text-mute">CAMPUSSPACE © 2026</p>
          <p className="mt-4 text-xs tracking-[0.12em]">{BRAND.tagline}</p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="font-display text-sm text-mute transition-colors hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
