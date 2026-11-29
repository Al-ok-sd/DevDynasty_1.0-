import { useState } from 'react';
import { Button, Checkbox, Input, Modal, Select } from '../ui/index.js';
import FormAlert from '../auth/FormAlert.jsx';
import { ROOM_TYPES } from '../../data/rooms.js';
import { FACILITY_INFO } from '../../data/facilities.js';

const FACILITIES = Object.keys(FACILITY_INFO);
const STATUS_OPTS = [
  { value: 'available', label: 'Available' },
  { value: 'unavailable', label: 'Unavailable' },
  { value: 'maintenance', label: 'Under maintenance' },
];
const BLANK = {
  id: '', number: '', name: '', type: 'classroom', building: '', floor: '1', capacity: '30', area: '40',
  facilities: ['Wi-Fi'], description: '', requiresApproval: false, status: 'available', maintenanceNote: '',
};

const int = (v) => (/^\d+$/.test(String(v).trim()) ? Number(v) : NaN);

function validate(f, { mode, existingIds }) {
  const e = {};
  if (!/^[A-Z0-9-]{3,10}$/.test(f.id)) e.id = '3-10 characters: capitals, numbers, dashes.';
  else if (mode === 'add' && existingIds.some((x) => x.toLowerCase() === f.id.toLowerCase())) e.id = 'This room ID already exists.';
  if (!f.number.trim() || f.number.trim().length > 6) e.number = 'Required (max 6 characters).';
  if (f.name.trim().length < 3) e.name = 'Enter a room name (min 3 characters).';
  if (!f.building.trim()) e.building = 'Building is required.';
  if (!(int(f.floor) >= 0 && int(f.floor) <= 30)) e.floor = '0 to 30 (0 = ground).';
  if (!(int(f.capacity) >= 1 && int(f.capacity) <= 1000)) e.capacity = '1 to 1000.';
  if (!(int(f.area) >= 1 && int(f.area) <= 2000)) e.area = '1 to 2000 m².';
  if (!f.facilities.length) e.facilities = 'Select at least one facility.';
  if (f.description.length > 240) e.description = 'Keep it under 240 characters.';
  return e;
}

function RoomForm({ mode, room, onSave, onClose, existingIds, buildings }) {
  const [f, setF] = useState(() => (room ? { ...BLANK, ...room, floor: String(room.floor), capacity: String(room.capacity), area: String(room.area) } : BLANK));
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState('');
  const errors = validate(f, { mode, existingIds });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const show = (k) => (touched ? errors[k] : undefined);
  const toggle = (name) =>
    setF((s) => ({ ...s, facilities: s.facilities.includes(name) ? s.facilities.filter((x) => x !== name) : [...s.facilities, name] }));

  const submit = (e) => {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    const data = {
      ...f,
      id: f.id.trim(),
      number: f.number.trim(),
      name: f.name.trim(),
      building: f.building.trim(),
      floor: Number(f.floor),
      capacity: Number(f.capacity),
      area: Number(f.area),
      description: f.description.trim() || 'No description provided.',
      maintenanceNote: f.status === 'maintenance' ? f.maintenanceNote.trim() : '',
    };
    const res = onSave(data);
    if (res.ok) onClose();
    else setError(res.error);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <h2 className="text-xl sm:text-2xl">{mode === 'add' ? 'ADD ROOM' : `EDIT ${room.id}`}</h2>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Room ID" placeholder="e.g. CLS-501" value={f.id} disabled={mode === 'edit'}
          onChange={(e) => setF((s) => ({ ...s, id: e.target.value.toUpperCase() }))} error={show('id')} />
        <Input label="Room number" placeholder="e.g. 501" value={f.number} onChange={set('number')} error={show('number')} />
        <Select label="Type" options={ROOM_TYPES} value={f.type} onChange={set('type')} />
      </div>

      <Input label="Room name" placeholder="e.g. Classroom 501" value={f.name} onChange={set('name')} error={show('name')} />

      <div className="grid gap-4 sm:grid-cols-4">
        <Input className="sm:col-span-2" label="Building" list="building-list" placeholder="Block A" value={f.building} onChange={set('building')} error={show('building')} />
        <Input label="Floor" type="number" min={0} value={f.floor} onChange={set('floor')} error={show('floor')} />
        <Input label="Max capacity" type="number" min={1} value={f.capacity} onChange={set('capacity')} error={show('capacity')} />
      </div>
      <datalist id="building-list">{buildings.map((b) => <option key={b} value={b} />)}</datalist>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Area (m²)" type="number" min={1} value={f.area} onChange={set('area')} error={show('area')} />
        <Select label="Availability status" options={STATUS_OPTS} value={f.status} onChange={set('status')} />
      </div>

      {f.status === 'maintenance' && (
        <Input label="Maintenance note (optional)" placeholder="e.g. Projector replacement until Friday" maxLength={120}
          value={f.maintenanceNote} onChange={set('maintenanceNote')} />
      )}

      <div>
        <span className="hud-label mb-2 block">Facilities</span>
        <div className="flex flex-wrap gap-2">
          {FACILITIES.map((name) => {
            const on = f.facilities.includes(name);
            return (
              <button key={name} type="button" aria-pressed={on} onClick={() => toggle(name)}
                className={`rounded-md border px-3 py-1.5 font-display text-xs transition-colors ${
                  on ? 'border-crimson bg-crimson-soft text-ink shadow-glow' : 'border-line text-mute hover:text-ink'
                }`}>{name}</button>
            );
          })}
        </div>
        {show('facilities') && <p className="mt-1.5 text-xs text-crimson">{errors.facilities}</p>}
      </div>

      <div>
        <label htmlFor="room-desc" className="hud-label mb-2 block">Description</label>
        <textarea id="room-desc" rows={3} value={f.description} onChange={set('description')}
          className="w-full rounded-md border border-line bg-panel px-3.5 py-2.5 text-sm text-ink placeholder:text-mute/60 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson" />
        {show('description') && <p className="mt-1.5 text-xs text-crimson">{errors.description}</p>}
      </div>

      <Checkbox label="Bookings require administrator approval" checked={f.requiresApproval}
        onChange={(e) => setF((s) => ({ ...s, requiresApproval: e.target.checked }))} />

      <FormAlert>{error}</FormAlert>

      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" className="flex-1">{mode === 'add' ? 'ADD ROOM' : 'SAVE CHANGES'}</Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>CANCEL</Button>
      </div>
    </form>
  );
}

export default function RoomFormModal({ open, onClose, ...rest }) {
  return (
    <Modal open={open} onClose={onClose} label="Room form" width="max-w-2xl">
      <RoomForm key={`${rest.mode}-${rest.room?.id ?? 'new'}-${open}`} onClose={onClose} {...rest} />
    </Modal>
  );
}
