export const ROOM_TYPES = [
  { value: 'seminar', label: 'Seminar Room' },
  { value: 'lab', label: 'Computer Lab' },
  { value: 'conference', label: 'Conference Room' },
  { value: 'classroom', label: 'Classroom' },
  { value: 'meeting', label: 'Meeting Room' },
  { value: 'auditorium', label: 'Auditorium' },
  { value: 'study', label: 'Study Pod' },
];

export const typeLabel = (t) => ROOM_TYPES.find((x) => x.value === t)?.label ?? t;
export const floorLabel = (f) => (f === 0 ? 'Ground Floor' : `Floor ${f}`);

// busy: share of hours occupied by background timetable. requiresApproval: bookings start as "pending".
export const ROOMS = [
  { id: 'SR-301', number: '301', name: 'Seminar Room 301', type: 'seminar', building: 'Block B', floor: 3, capacity: 60, area: 85, facilities: ['Projector', 'Whiteboard', 'Sound System', 'Microphone', 'AC', 'Wi-Fi'], busy: 0.35, requiresApproval: true, description: 'Tiered seminar space with a presentation wall and amplified audio. Suited to talks, thesis defences and workshops.' },
  { id: 'CL-202', number: '202', name: 'Computer Lab 202', type: 'lab', building: 'Block C', floor: 2, capacity: 40, area: 90, facilities: ['Computers', 'Projector', 'Printer', 'AC', 'Wi-Fi', 'Power Outlets'], busy: 0.45, requiresApproval: false, description: 'Forty workstations with dual monitors, an instructor station and a shared printer. Ideal for coding labs and software practice.' },
  { id: 'CR-105', number: '105', name: 'Conference Room 105', type: 'conference', building: 'Admin Block', floor: 1, capacity: 20, area: 42, facilities: ['Video Conferencing', 'Smart TV', 'Whiteboard', 'AC', 'Wi-Fi'], busy: 0.3, requiresApproval: true, description: 'Boardroom-style layout with a conferencing camera and wall display. Suited to committee meetings and remote calls.' },
  { id: 'CLS-401', number: '401', name: 'Classroom 401', type: 'classroom', building: 'Block A', floor: 4, capacity: 50, area: 70, facilities: ['Projector', 'Whiteboard', 'AC', 'Wi-Fi'], busy: 0.4, requiresApproval: false, description: 'Standard lecture classroom with flexible desk seating and a ceiling projector.' },
  { id: 'MR-203', number: '203', name: 'Meeting Room 203', type: 'meeting', building: 'Admin Block', floor: 2, capacity: 12, area: 28, facilities: ['Smart TV', 'Whiteboard', 'Wi-Fi', 'AC'], busy: 0.3, requiresApproval: false, description: 'Compact room for small team discussions, project check-ins and interviews.' },
  { id: 'AUD-A1', number: 'A1', name: 'Auditorium A1', type: 'auditorium', building: 'Block A', floor: 0, capacity: 250, area: 420, facilities: ['Projector', 'Sound System', 'Microphone', 'AC', 'Wi-Fi'], busy: 0.25, requiresApproval: true, description: 'Main campus auditorium with a stage, tiered seating and a full sound system. Used for orientations, seminars and events.' },
  { id: 'CL-301', number: '301', name: 'Computer Lab 301', type: 'lab', building: 'Block C', floor: 3, capacity: 36, area: 80, facilities: ['Computers', 'Projector', 'AC', 'Wi-Fi', 'Power Outlets'], busy: 0.5, requiresApproval: false, description: 'Thirty-six workstation lab used for networking and database coursework.' },
  { id: 'CLS-204', number: '204', name: 'Classroom 204', type: 'classroom', building: 'Block B', floor: 2, capacity: 45, area: 64, facilities: ['Projector', 'Whiteboard', 'Wi-Fi'], busy: 0.4, requiresApproval: false, description: 'Bright mid-size classroom with moveable desks for group work.' },
  { id: 'SP-107', number: '107', name: 'Library Study Pod 7', type: 'study', building: 'Central Library', floor: 1, capacity: 6, area: 9, facilities: ['Wi-Fi', 'Power Outlets', 'AC'], busy: 0.35, requiresApproval: false, description: 'Quiet enclosed pod for focused study or small group revision.' },
  { id: 'SR-402', number: '402', name: 'Seminar Room 402', type: 'seminar', building: 'Block B', floor: 4, capacity: 80, area: 110, facilities: ['Projector', 'Sound System', 'Microphone', 'AC', 'Wi-Fi'], busy: 0.3, requiresApproval: true, description: 'Large seminar room with tiered seating, suited to guest lectures and club events.' },
  { id: 'MR-305', number: '305', name: 'Meeting Room 305', type: 'meeting', building: 'Admin Block', floor: 3, capacity: 10, area: 24, facilities: ['Smart TV', 'Wi-Fi', 'AC'], busy: 0.2, requiresApproval: false, description: 'Quiet small meeting space with a wall display.' },
  { id: 'CLS-110', number: '110', name: 'Classroom 110', type: 'classroom', building: 'Block A', floor: 1, capacity: 60, area: 80, facilities: ['Projector', 'Whiteboard', 'AC', 'Wi-Fi'], busy: 0.45, requiresApproval: false, description: 'Ground-level large classroom with easy access, suited to big lecture groups.' },
];

export const BUILDINGS = [...new Set(ROOMS.map((r) => r.building))];
export const getRoom = (id) => ROOMS.find((r) => r.id === id);
