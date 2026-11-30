import mongoose from 'mongoose';

export const ROOM_TYPES = Object.freeze([
  'classroom',
  'laboratory',
  'seminar_room',
  'conference_room',
  'meeting_room',
  'auditorium',
  'study_pod',
]);

export const ROOM_STATUSES = Object.freeze(['available', 'maintenance', 'inactive']);

// Trim, lowercase and de-duplicate facilities (e.g. "Projector", "projector " -> "projector").
const normalizeFacilities = (items) =>
  Array.isArray(items)
    ? [...new Set(items.map((item) => String(item).trim().toLowerCase()).filter(Boolean))]
    : items;

const roomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Room name is required'],
      trim: true,
      minlength: [2, 'Room name must be at least 2 characters'],
      maxlength: [100, 'Room name cannot exceed 100 characters'],
    },

    // Human-readable code shown to users, e.g. "R-301". Not the MongoDB _id.
    roomId: {
      type: String,
      required: [true, 'Room ID is required'],
      unique: true,
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9-]{2,20}$/, 'Room ID may contain letters, numbers and hyphens (2-20 characters)'],
    },

    number: { type: String, trim: true, maxlength: 10, default: '' },

    building: {
      type: String,
      required: [true, 'Building is required'],
      trim: true,
      maxlength: [100, 'Building name cannot exceed 100 characters'],
    },

    floor: {
      type: Number,
      required: [true, 'Floor is required'],
      min: [0, 'Floor cannot be negative'], // 0 = ground floor
      max: [100, 'Floor number is too high'],
      validate: { validator: Number.isInteger, message: 'Floor must be a whole number' },
    },

    capacity: {
      type: Number,
      required: [true, 'Capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [1000, 'Capacity cannot exceed 1000'],
      validate: { validator: Number.isInteger, message: 'Capacity must be a whole number' },
    },

    area: { type: Number, min: 0, max: 2000, default: null },

    requiresApproval: { type: Boolean, default: false },

    roomType: {
      type: String,
      required: [true, 'Room type is required'],
      enum: { values: ROOM_TYPES, message: '{VALUE} is not a valid room type' },
    },

    facilities: {
      type: [{ type: String, maxlength: [50, 'Facility name is too long'] }],
      set: normalizeFacilities,
      default: [],
    },

    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },

    // URL or storage path of the room photo.
    image: { type: String, trim: true, default: null },

    status: {
      type: String,
      enum: { values: ROOM_STATUSES, message: '{VALUE} is not a valid room status' },
      default: 'available',
    },

    // Permanent room QR identity (printed on the door). Opaque random token: it contains no room data.
    // select:false keeps it out of every normal query; only the admin QR endpoints load it explicitly.
    qrCodeId: { type: String, select: false, default: undefined },
    qrCodeActive: { type: Boolean, default: false },
    qrCodeGeneratedAt: { type: Date, default: null },

    // Filled while status is "maintenance" (see /api/admin/rooms/:id/maintenance).
    maintenanceSince: { type: Date, default: null },
    maintenanceUntil: { type: Date, default: null }, // expected end (calendar date), optional
    maintenanceNote: { type: String, trim: true, maxlength: 300, default: null },
  },
  { timestamps: true }
);

// ---- Indexes ----
// roomId: unique index is created by `unique: true` above.
// The same room name cannot be registered twice within one building.
roomSchema.index({ building: 1, name: 1 }, { unique: true });
roomSchema.index({ building: 1, floor: 1 });
roomSchema.index({ roomType: 1, status: 1 });
roomSchema.index({ capacity: 1 });
// Unique QR identity per room (rooms without one are not indexed).
roomSchema.index({ qrCodeId: 1 }, { unique: true, partialFilterExpression: { qrCodeId: { $type: 'string' } } });

const Room = mongoose.model('Room', roomSchema);

export default Room;
