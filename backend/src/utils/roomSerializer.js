export const toRoomResponse = (room) => ({
  id: String(room._id),
  roomId: room.roomId,
  number: room.number ?? '',
  name: room.name,
  building: room.building,
  floor: room.floor,
  capacity: room.capacity,
  area: room.area ?? null,
  requiresApproval: room.requiresApproval ?? false,
  roomType: room.roomType,
  facilities: room.facilities ?? [],
  description: room.description ?? '',
  image: room.image ?? null,
  status: room.status,
  isBookable: room.status === 'available',
  createdAt: room.createdAt,
  updatedAt: room.updatedAt,
});

// Admin-only view: adds maintenance details.
export const toAdminRoomResponse = (room) => ({
  ...toRoomResponse(room),
  maintenance:
    room.status === 'maintenance'
      ? {
          since: room.maintenanceSince ?? null,
          until: room.maintenanceUntil ? room.maintenanceUntil.toISOString().slice(0, 10) : null,
          note: room.maintenanceNote ?? null,
        }
      : null,
});
