import { DoorOpen, CalendarCheck, Users, BadgeCheck, ShieldCheck, Radio, QrCode, CalendarClock } from 'lucide-react';

export const STATS = [
  { label: 'TOTAL ROOMS', value: 184, sub: 'Across 7 academic blocks', fill: 100, icon: DoorOpen, tone: 'crimson' },
  { label: 'AVAILABLE SPACES', value: 47, sub: '26% of capacity free now', fill: 26, icon: BadgeCheck, tone: 'ok' },
  { label: 'ACTIVE BOOKINGS', value: 126, sub: '68% room utilisation today', fill: 68, icon: CalendarCheck, tone: 'ember' },
  { label: 'VERIFIED USERS', value: 3842, sub: '92% of registered accounts', fill: 92, icon: Users, tone: 'crimson' },
];

export const FEATURES = [
  {
    title: 'Secure Authentication',
    text: 'University ID verification with role-based access for students, faculty and staff.',
    icon: ShieldCheck,
  },
  {
    title: 'Real-Time Availability',
    text: 'Live room status across every block, updated the moment a booking is made or released.',
    icon: Radio,
  },
  {
    title: 'QR-Based Access',
    text: 'Scan the QR on the room door to confirm you are inside. Late arrivals are released automatically.',
    icon: QrCode,
  },
  {
    title: 'Intelligent Booking Management',
    text: 'Conflict detection, approvals and usage insights keep every schedule clean and fair.',
    icon: CalendarClock,
  },
];

export const LIVE_FEED = [
  { room: 'Auditorium A1', block: 'Block A', status: 'Occupied', tone: 'danger' },
  { room: 'Computer Lab 301', block: 'Block C', status: 'Available', tone: 'success' },
  { room: 'Seminar Hall 2B', block: 'Block B', status: 'Reserved', tone: 'warning' },
  { room: 'Library Study Pod', block: 'Library', status: 'Available', tone: 'success' },
];
