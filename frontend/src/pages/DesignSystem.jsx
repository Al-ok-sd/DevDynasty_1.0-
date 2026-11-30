import { CalendarCheck, Search, ShieldCheck } from 'lucide-react';
import PageTransition from '../components/PageTransition.jsx';
import { Badge, Button, Card, Input, SectionHeading, StatusIndicator } from '../components/ui/index.js';
import { useApp } from '../context/AppContext.jsx';

const palette = [
  ['Background', '#08090C'], ['Secondary', '#121419'], ['Card', '#191C23'],
  ['Primary accent', '#E63946'], ['Secondary accent', '#FF6B35'], ['Main text', '#F5F5F5'],
  ['Secondary text', '#9297A1'], ['Success', '#39D98A'], ['Warning', '#FFB020'],
];

export default function DesignSystem() {
  const { addToast, setAlertLevel } = useApp();

  return (
    <PageTransition className="space-y-14">
      <SectionHeading as="h1" title="Design system" subtitle="Tokens and components used across CampusSpace." />

      <section>
        <h3 className="mb-4">Colors</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {palette.map(([name, hex]) => (
            <div key={hex} className="surface overflow-hidden">
              <div className="h-16" style={{ background: hex }} />
              <div className="p-3">
                <p className="font-display text-sm text-ink">{name}</p>
                <p className="text-xs">{hex}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-4">Typography</h3>
        <Card className="space-y-3">
          <h1>Heading one</h1>
          <h2>Heading two</h2>
          <h3>Heading three</h3>
          <p>Body text in Figtree. Headings use Chakra Petch for a technical, HUD-like voice.</p>
        </Card>
      </section>

      <section>
        <h3 className="mb-4">Buttons and status</h3>
        <div className="flex flex-wrap items-center gap-4">
          <Button icon={CalendarCheck}>Book room</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ember">Ember</Button>
          <Button variant="ghost">Ghost</Button>
          <Button size="sm">Small</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Badge tone="success" icon={ShieldCheck}>Available</Badge>
          <Badge tone="warning">Pending</Badge>
          <Badge tone="danger">Occupied</Badge>
          <Badge>Neutral</Badge>
          <StatusIndicator tone="success" label="Stable" />
          <StatusIndicator tone="warning" label="Elevated" />
          <StatusIndicator tone="danger" label="Critical" />
        </div>
      </section>

      <section>
        <h3 className="mb-4">Cards</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <Card hover>Metal surface</Card>
          <Card variant="glass" hud>Glass with HUD corners</Card>
          <Card glow>Red glow border</Card>
        </div>
      </section>

      <section>
        <h3 className="mb-4">Inputs, toasts and alert level</h3>
        <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
          <Input label="Search rooms" icon={Search} placeholder="Lab 301, Auditorium..." />
          <Input label="Student ID" placeholder="e.g. 2024-0001" error="Student ID is required." />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="secondary" size="sm" onClick={() => addToast({ title: 'Room booked', message: 'Lab 301 is yours at 10:00.', tone: 'success' })}>Success toast</Button>
          <Button variant="secondary" size="sm" onClick={() => addToast({ title: 'Booking conflict', message: 'That slot was just taken.', tone: 'danger' })}>Danger toast</Button>
          <Button variant="ghost" size="sm" onClick={() => setAlertLevel('ELEVATED')}>Alert: elevated</Button>
          <Button variant="ghost" size="sm" onClick={() => setAlertLevel('CRITICAL')}>Alert: critical</Button>
          <Button variant="ghost" size="sm" onClick={() => setAlertLevel('STABLE')}>Reset alert</Button>
        </div>
      </section>
    </PageTransition>
  );
}
