export const BRAND = {
  name: 'CAMPUSSPACE',
  university: 'PRESIDENCY UNIVERSITY',
  country: 'Bangladesh',
  tagline: 'CONTROL YOUR SPACE. SECURE YOUR FUTURE.',
};

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/rooms', label: 'Explore Rooms' },
  { to: '/about', label: 'About' },
  { to: '/login', label: 'Login' },
];

export const NAV_CTA = { to: '/register', label: 'Get Started' };

export const ALERT_LEVELS = {
  STABLE: { label: 'Systems stable', tone: 'success' },
  ELEVATED: { label: 'Elevated demand', tone: 'warning' },
  CRITICAL: { label: 'Capacity critical', tone: 'danger' },
};
