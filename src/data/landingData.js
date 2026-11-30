import { ShieldCheck, Radio, QrCode, CalendarClock } from 'lucide-react';

export const FEATURES = [
  {
    title: 'Secure Authentication',
    text: 'Verified accounts and server-enforced roles protect booking and administration actions.',
    icon: ShieldCheck,
  },
  {
    title: 'Server-Verified Availability',
    text: 'Availability comes from the API and is checked again before each reservation is submitted.',
    icon: Radio,
  },
  {
    title: 'QR-Based Access',
    text: 'A room QR identifies the room; the server checks booking eligibility and records check-in.',
    icon: QrCode,
  },
  {
    title: 'Intelligent Booking Management',
    text: 'Server-side conflict checks and approval workflows help keep reservations consistent.',
    icon: CalendarClock,
  },
];
