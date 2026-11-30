import { BookOpen, Building, GraduationCap, Monitor, Presentation, Repeat, Users, Video } from 'lucide-react';
import { motion } from 'framer-motion';
import Panel from './Panel.jsx';
import { Badge, Button, Card } from '../ui/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useBookings } from '../../context/BookingContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { freeHours } from '../../utils/availability.js';
import { recentRooms } from '../../utils/bookings.js';
import { timeAgo } from '../../utils/bookings.js';
import { toISO } from '../../utils/time.js';

const ICONS = { lab: Monitor, study: BookOpen, seminar: Presentation, meeting: Users, conference: Video, classroom: GraduationCap, auditorium: Presentation };

export default function RecentRooms() {
  const { user } = useAuth();
  const { myBookings, availability, now } = useBookings();
  const { getRoom } = useRooms();
  const items = recentRooms(myBookings, now, getRoom);

  return (
    <Panel title="RECENTLY BOOKED ROOMS" icon={Building}>
      {items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {items.map(({ room, times, last }, i) => {
            const Icon = ICONS[room.type] ?? Building;
            const free = freeHours(room, toISO(now), availability, user?.id, now).length;
            return (
              <motion.div key={room.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + i * 0.07 }}>
                <Card variant="glass" hover className="flex h-full flex-col !p-4">
                  <div className="flex items-start justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-md border border-crimson/40 bg-crimson-soft text-crimson"><Icon size={20} /></span>
                    <Badge tone={free ? 'success' : 'danger'}>{free ? 'Available' : 'Fully booked'}</Badge>
                  </div>
                  <h3 className="mt-4 text-base text-ink">{room.name}</h3>
                  <p className="text-xs">{room.building}</p>
                  <div className="mt-3 flex items-center gap-4 text-xs">
                    <span className="flex items-center gap-1.5"><Users size={13} /> {room.capacity}</span>
                    <span className="flex items-center gap-1.5"><Repeat size={13} /> {times}x booked</span>
                  </div>
                  <p className="mt-1 text-xs text-mute/80">Latest: {timeAgo(`${last}T12:00:00`, now).replace('Just now', 'Today')}</p>
                  <Button to={`/rooms/${room.id}`} variant="secondary" size="sm" className="mt-4 w-full">Book again</Button>
                </Card>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <p className="py-6 text-center text-sm">Rooms you book will appear here.</p>
      )}
    </Panel>
  );
}
