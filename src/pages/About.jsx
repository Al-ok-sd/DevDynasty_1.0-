import { motion } from 'framer-motion';
import { CalendarCheck, GraduationCap, KeyRound, Presentation, QrCode, Search, ShieldCheck, Users } from 'lucide-react';
import PageTransition from '../components/PageTransition.jsx';
import { Badge, Button, Card, SectionHeading } from '../components/ui/index.js';
import { useAuth } from '../context/AuthContext.jsx';

const STEPS = [
  { icon: ShieldCheck, title: 'Verify identity', text: 'Sign in with your Presidency University email. Role-based access keeps each account in its lane.' },
  { icon: Search, title: 'Find a space', text: 'Filter classrooms, labs, seminar rooms and halls by type, size, building, date and time.' },
  { icon: CalendarCheck, title: 'Reserve', text: 'Conflicts are blocked before they happen. Some rooms confirm instantly, others go to approval.' },
  { icon: QrCode, title: 'Check in', text: 'Scan the door QR. The server verifies your account, room, booking, and check-in window; the record does not unlock a physical door.' },
];

const ROLES = [
  { icon: GraduationCap, title: 'Students', text: 'Book study pods, labs and classrooms for projects, revision and group work.' },
  { icon: Presentation, title: 'Teachers', text: 'Reserve classrooms and labs for extra lectures and exams with fast approval.' },
  { icon: Users, title: 'Club moderators', text: 'Request seminar rooms and the auditorium for club events and meetings.' },
  { icon: KeyRound, title: 'Administrators', text: 'Approve requests, manage rooms and users, and monitor security from one console.' },
];

const container = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.45 } } };

function Grid({ data, cols }) {
  return (
    <motion.div variants={container} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }} className={`mt-10 grid gap-5 sm:grid-cols-2 ${cols}`}>
      {data.map((d) => (
        <motion.div key={d.title} variants={item}>
          <Card hover className="h-full">
            <span className="flex h-12 w-12 items-center justify-center rounded-md border border-crimson/50 bg-crimson-soft text-crimson shadow-glow"><d.icon size={24} /></span>
            <h3 className="mt-5 text-ink">{d.title}</h3>
            <p className="mt-2 text-sm">{d.text}</p>
          </Card>
        </motion.div>
      ))}
    </motion.div>
  );
}

export default function About() {
  const { user } = useAuth();
  return (
    <PageTransition className="space-y-20">
      <section>
        <Badge tone="danger" className="mb-5">Presidency University, Bangladesh</Badge>
        <SectionHeading as="h1" title="ABOUT CAMPUSSPACE"
          subtitle="CampusSpace is the command center for university rooms: one secure place to discover, reserve and manage every space on campus." />
        <Card variant="glass" hud className="mt-10 max-w-3xl">
          <p className="text-base text-ink">
            Room booking should not mean paper forms, double bookings and locked doors. CampusSpace shows live availability, blocks
            conflicts, routes sensitive rooms to an administrator and confirms you arrived when you scan the QR code on the room door.
          </p>
          <p className="mt-4 text-sm">
            Account, room, booking, academic schedule, and check-in data are handled by the CampusSpace API. Active academic classes
            reserve their rooms against booking requests. QR check-in records attendance but does not control a physical door lock.
          </p>
        </Card>
      </section>

      <section>
        <SectionHeading title="HOW IT WORKS" subtitle="Four steps from login to the door." />
        <Grid data={STEPS} cols="lg:grid-cols-4" />
      </section>

      <section>
        <SectionHeading title="BUILT FOR EVERY ROLE" subtitle="Each account type sees the tools it needs." />
        <Grid data={ROLES} cols="lg:grid-cols-4" />
      </section>

      <section className="text-center">
        <SectionHeading align="center" title="CONTROL YOUR SPACE" subtitle="Browse the room catalog or sign in to start booking." />
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Button to="/rooms" size="lg">EXPLORE ROOMS</Button>
          {!user && <Button to="/register" size="lg" variant="secondary">GET STARTED</Button>}
        </div>
      </section>
    </PageTransition>
  );
}
