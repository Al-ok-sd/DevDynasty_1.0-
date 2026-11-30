import { useMemo } from 'react';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useRooms } from '../../context/RoomContext.jsx';
import { effective, maps, occEnd, occStart, occStatus } from '../../utils/academic.js';

// Academic data with derived fields: effective values (after overrides), display status, start/end Dates.
export default function useAcademicView() {
  const ctx = useAcademic();
  const { rooms } = useRooms();
  const view = useMemo(() => {
    const { sch, sem } = maps(ctx.store);
    const roomName = (id) => rooms.find((r) => r.id === id)?.name ?? id;
    const occs = ctx.store.occurrences.map((o) => ({ ...o, eff: effective(o), disp: occStatus(o, ctx.now, sch, sem), start: occStart(o), end: occEnd(o) }));
    return { sch, sem, roomName, occs };
  }, [ctx.store, ctx.now, rooms]);
  return { ...ctx, ...view, rooms };
}
