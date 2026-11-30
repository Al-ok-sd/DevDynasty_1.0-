const idOf = (value) => (value?._id ? String(value._id) : value ? String(value) : null);

export const toCheckInResponse = (log) => {
  const booking = log.bookingId?.bookingId ? log.bookingId : null;
  const room = log.roomId?.name ? log.roomId : null;
  const owner = log.ownerId?.fullName ? log.ownerId : null;
  const verifier = log.verifiedBy?.fullName ? log.verifiedBy : null;

  return {
    id: String(log._id),
    result: log.result,
    reason: log.reason,
    bookingId: idOf(log.bookingId),
    ...(booking && {
      booking: {
        bookingId: booking.bookingId,
        date: booking.date ? new Date(booking.date).toISOString().slice(0, 10) : null,
        startTime: booking.startTime,
        endTime: booking.endTime,
        status: booking.status,
      },
    }),
    roomId: idOf(log.roomId),
    ...(room && { room: { roomId: room.roomId, name: room.name, building: room.building, floor: room.floor } }),
    ...(owner && {
      owner: { id: String(owner._id), fullName: owner.fullName, email: owner.email, studentId: owner.studentId ?? null },
    }),
    ...(verifier && { verifiedBy: { id: String(verifier._id), fullName: verifier.fullName, role: verifier.role } }),
    tokenFingerprint: log.tokenFingerprint ?? null,
    ipAddress: log.ipAddress ?? null,
    userAgent: log.userAgent ?? null,
    createdAt: log.createdAt,
  };
};
