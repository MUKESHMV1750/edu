import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import api from '../../services/api';
import BookingManagement from '../staff/BookingManagement';

export default function ClassroomManagement() {
  const [classrooms, setClassrooms] = useState([]);
  const [form, setForm] = useState({
    roomCode: '', name: '', building: 'CSE Academic Block', capacity: 60,
    latitude: 11.3917, longitude: 79.7136, geofenceRadius: 120, equipment: 'Smart Board, Projector',
  });

  const loadRooms = async () => {
    const { data } = await api.get('/bookings/classrooms');
    setClassrooms(data.classrooms || []);
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    await api.post('/department/classrooms', form);
    setForm({ roomCode: '', name: '', building: 'CSE Academic Block', capacity: 60, latitude: 11.3917, longitude: 79.7136, geofenceRadius: 120, equipment: 'Smart Board, Projector' });
    loadRooms();
  };

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slateDark">Classroom & Geofence Management</h1>
          <p className="text-xs text-gray-400 mt-0.5">Configure classrooms, GPS geofence coordinates, and manage bookings ({classrooms.length} rooms)</p>
        </div>

        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input required placeholder="Room Code (e.g. CSE-201)" value={form.roomCode} onChange={(e) => setForm({ ...form, roomCode: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input required placeholder="Classroom Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input type="number" placeholder="Capacity" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input type="number" placeholder="Geofence Radius (m)" value={form.geofenceRadius} onChange={(e) => setForm({ ...form, geofenceRadius: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input type="number" step="any" placeholder="Latitude" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input type="number" step="any" placeholder="Longitude" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input placeholder="Equipment" value={form.equipment} onChange={(e) => setForm({ ...form, equipment: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab">
            <Plus className="w-4 h-4" /> Add Classroom
          </button>
        </form>
      </div>

      <BookingManagement />
    </div>
  );
}
