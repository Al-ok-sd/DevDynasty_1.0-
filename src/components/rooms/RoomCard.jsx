import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Building2, Layers, Users } from 'lucide-react';
import RoomImage from './RoomImage.jsx';
import { Badge, Card } from '../ui/index.js';
import { floorLabel, typeLabel } from '../../data/rooms.js';
import { facilityInfo } from '../../data/facilities.js';
import { fmtDate, hourLabel } from '../../utils/time.js';

export default function RoomCard({ room, status, free, range, date, index }) {
  const available = status === 'available';
  const offline = status === 'offline';
  const query = `?date=${date}${range ? `&start=${hourLabel(range.s)}&end=${hourLabel(range.e)}` : ''}`;
  const shown = room.facilities.slice(0, 4);
  const extra = room.facilities.length - shown.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.04 }}
      className="h-full"
    >
      <Link to={`/rooms/${room.id}${query}`} className="group block h-full" aria-label={`${room.name}, ${available ? 'available' : 'booked'}`}>
        <Card hover className="flex h-full flex-col overflow-hidden !p-0">
          <div className="relative aspect-[16/9] overflow-hidden border-b border-line">
            <RoomImage type={room.type} className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-105" />
            <div className="absolute left-3 top-3">
              <Badge tone={available ? 'success' : offline ? 'warning' : 'danger'} className="backdrop-blur">
                {available ? 'Available' : offline ? (room.status === 'maintenance' ? 'Under maintenance' : 'Unavailable') : range ? 'Booked' : 'Fully booked'}
              </Badge>
            </div>
            <span className="absolute right-3 top-3 rounded border border-white/10 bg-void/70 px-2 py-0.5 font-display text-xs text-ink backdrop-blur">
              {typeLabel(room.type)}
            </span>
          </div>

          <div className="flex flex-1 flex-col p-5">
            <h3 className="text-lg text-ink">{room.name}</h3>
            <p className="mt-0.5 font-display text-xs tracking-[0.14em] text-crimson">ID {room.id}</p>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              <span className="flex items-center gap-1.5"><Building2 size={14} /> {room.building}</span>
              <span className="flex items-center gap-1.5"><Layers size={14} /> {floorLabel(room.floor)}</span>
              <span className="flex items-center gap-1.5"><Users size={14} /> Max {room.capacity}</span>
            </div>

            <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Facilities">
              {shown.map((f) => {
                const Icon = facilityInfo(f).icon;
                return (
                  <li key={f} className="flex items-center gap-1.5 rounded border border-line bg-panel/70 px-2 py-1 text-xs text-mute">
                    <Icon size={12} /> {f}
                  </li>
                );
              })}
              {extra > 0 && <li className="rounded border border-line px-2 py-1 text-xs text-mute">+{extra}</li>}
            </ul>

            <div className="mt-auto flex items-center justify-between pt-5 text-sm">
              <span className={available ? 'text-ok' : 'text-mute'}>
                {offline
                  ? 'Not open for booking'
                  : range
                  ? available ? `Free ${hourLabel(range.s)}-${hourLabel(range.e)}` : 'Slot unavailable'
                  : `${free.length} slot${free.length === 1 ? '' : 's'} free, ${fmtDate(date)}`}
              </span>
              <span className="flex items-center gap-1 font-display text-xs tracking-wider text-ink transition-colors group-hover:text-crimson">
                VIEW <ArrowRight size={14} />
              </span>
            </div>
          </div>
        </Card>
      </Link>
    </motion.div>
  );
}
