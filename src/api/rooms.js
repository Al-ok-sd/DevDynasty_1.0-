import { api } from './client.js';

const TYPE_TO_UI = {
  classroom: 'classroom',
  laboratory: 'lab',
  seminar_room: 'seminar',
  conference_room: 'conference',
  meeting_room: 'meeting',
  auditorium: 'auditorium',
  study_pod: 'study',
};

const TYPE_TO_API = Object.fromEntries(Object.entries(TYPE_TO_UI).map(([apiType, uiType]) => [uiType, apiType]));

export function mapRoom(room) {
  return {
    ...room,
    roomId: room.roomId,
    number: room.number || room.roomId,
    type: TYPE_TO_UI[room.roomType] ?? room.roomType,
    status: room.status === 'inactive' ? 'unavailable' : room.status,
    area: room.area ?? 0,
    busy: 0,
    requiresApproval: room.requiresApproval ?? false,
    maintenanceNote: room.maintenance?.note ?? '',
  };
}

export function toRoomPayload(room) {
  const status = room.status === 'unavailable' ? 'inactive' : room.status;
  return {
    ...(room.name !== undefined && { name: room.name }),
    ...((room.roomId !== undefined || room.id !== undefined) && { roomId: room.roomId ?? room.id }),
    ...(room.number !== undefined && { number: room.number }),
    ...(room.building !== undefined && { building: room.building }),
    ...(room.floor !== undefined && { floor: Number(room.floor) }),
    ...(room.capacity !== undefined && { capacity: Number(room.capacity) }),
    ...(room.area !== undefined && { area: Number(room.area) }),
    ...(room.requiresApproval !== undefined && { requiresApproval: Boolean(room.requiresApproval) }),
    ...(room.type !== undefined && { roomType: TYPE_TO_API[room.type] ?? room.type }),
    ...(room.facilities !== undefined && { facilities: room.facilities }),
    ...(room.description !== undefined && { description: room.description }),
    ...(room.image !== undefined && { image: room.image }),
    ...(status !== undefined && { status }),
  };
}

export const listRooms = async (query = {}) => {
  const first = (await api('/rooms', { query: { ...query, page: 1, limit: 50 } })).data;
  const rooms = [...first.rooms];
  for (let page = 2; page <= first.pagination.totalPages; page += 1) {
    const result = (await api('/rooms', { query: { ...query, page, limit: 50 } })).data;
    rooms.push(...result.rooms);
  }
  return {
    rooms: rooms.map(mapRoom),
    pagination: first.pagination,
  };
};

export const getRoom = async (id) => mapRoom((await api(`/rooms/${encodeURIComponent(id)}`)).data.room);

export const getAvailability = async (id, date) =>
  (await api(`/rooms/${encodeURIComponent(id)}/availability`, { query: { date } })).data;

export const createRoom = async (room) =>
  mapRoom((await api('/rooms', { method: 'POST', body: toRoomPayload(room) })).data.room);

export const updateRoom = async (id, room) =>
  mapRoom((await api(`/rooms/${encodeURIComponent(id)}`, { method: 'PUT', body: toRoomPayload(room) })).data.room);

export const deleteRoom = async (id) =>
  (await api(`/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' })).data;
