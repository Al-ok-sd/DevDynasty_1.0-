import { Link } from 'react-router-dom';
import { BRAND } from '../data/siteData.js';

export default function Logo({ className = '' }) {
  return (
    <Link to="/" className={`flex items-center gap-3 ${className}`} aria-label="CampusSpace home">
      <svg width="38" height="38" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M16 3l11 6.3v13.4L16 29 5 22.7V9.3z" stroke="#E63946" strokeWidth="1.8" />
        <path d="M16 10v12M10.5 13.2L16 10l5.5 3.2" stroke="#FF6B35" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="16" cy="16" r="1.6" fill="#E63946" />
      </svg>
      <span className="leading-none">
        <span className="block font-display text-lg font-bold tracking-[0.14em] text-ink">{BRAND.name}</span>
        <span className="mt-1 block font-display text-[0.62rem] tracking-[0.28em] text-mute">{BRAND.university}</span>
      </span>
    </Link>
  );
}
