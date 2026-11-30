import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as roomApi from '../api/rooms.js';
import { useApp } from './AppContext.jsx';

const RoomContext = createContext(null);

export function RoomProvider({ children }) {
  const { addToast } = useApp();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshRooms = useCallback(async () => {
    try {
      const result = await roomApi.listRooms();
      setRooms(result.rooms);
      setError('');
      return { ok: true, rooms: result.rooms };
    } catch (error) {
      setError(error.message);
      addToast({ title: 'Could not load rooms', message: error.message, tone: 'danger', duration: 8000 });
      return { ok: false, error: error.message };
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    refreshRooms();
  }, [refreshRooms]);

  const getRoom = useCallback((id) => rooms.find((room) => room.id === id || room.roomId === id), [rooms]);
  const roomName = useCallback((id) => getRoom(id)?.name ?? id, [getRoom]);
  const buildings = useMemo(() => [...new Set(rooms.map((room) => room.building))].sort(), [rooms]);

  const addRoom = useCallback(async (data) => {
    try {
      const room = await roomApi.createRoom(data);
      setRooms((current) => [...current, room]);
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  }, []);

  const updateRoom = useCallback(async (id, patch) => {
    try {
      const room = await roomApi.updateRoom(id, patch);
      setRooms((current) => current.map((item) => item.id === room.id ? room : item));
      return { ok: true, room };
    } catch (error) {
      return { ok: false, error: error.message, code: error.code };
    }
  }, []);

  const deleteRoom = useCallback(async (id) => {
    try {
      const result = await roomApi.deleteRoom(id);
      if (result.action === 'deactivated') {
        const room = roomApi.mapRoom(result.room);
        setRooms((current) => current.map((item) => item.id === id ? room : item));
      } else {
        setRooms((current) => current.filter((room) => room.id !== id));
      }
      return { ok: true, ...result };
    } catch (error) {
      return { ok: false, error: error.message, code: error.code };
    }
  }, []);

  const getAvailability = useCallback((id, date) => roomApi.getAvailability(id, date), []);

  const value = useMemo(() => ({
    rooms,
    loading,
    error,
    getRooms: () => rooms,
    getRoom,
    roomName,
    buildings,
    getAvailability,
    refreshRooms,
    addRoom,
    updateRoom,
    deleteRoom,
  }), [rooms, loading, error, getRoom, roomName, buildings, getAvailability, refreshRooms, addRoom, updateRoom, deleteRoom]);

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRooms() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRooms must be used inside <RoomProvider>');
  return ctx;
}
