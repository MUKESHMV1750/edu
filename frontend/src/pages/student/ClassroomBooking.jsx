import React, { useEffect, useState } from 'react';
import { Building2, CalendarCheck, XCircle } from 'lucide-react';
import api from '../../services/api';

export default function StudentClassroomBooking() {
  const [classrooms, setClassrooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({
    classroomId: '',
    bookingDate: new Date().toISOString().slice(0, 10),
    startTime: '14:00',
    endTime: '15:30',
    purpose: '',
  });
  const [msg, setMsg] = useState(null);

  const loadAll = async () => {
    const [clsRes, bkRes] = await Promise.all([
      api.get('/bookings/classrooms'),
      api.get('/bookings'),
    ]);
    const rooms = clsRes.data.classrooms || [];
    setClassrooms(rooms);
    if (rooms.length && !form.classroomId) {
      setForm((f) => ({ ...f, classroomId: rooms[0].id }));
    }
    setBookings(bkRes.data.bookings || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (form.startTime >= form.endTime) {
      return setMsg({ type: 'error', text: 'End time must be after start time.' });
    }
    try {
      await api.post('/bookings', form);
      setMsg({ type: 'success', text: 'Booking request submitted! Awaiting Staff/Admin approval.' });
      setForm((f) => ({ ...f, purpose: '' }));
      loadAll();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'Booking failed' });
    }
  };

  const handleCancel = async (id) => {
    await api.patch(`/bookings/${id}/status`, { status: 'Cancelled' });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Smart Classroom Booking</h1>
        <p className="text-xs text-gray-400 mt-0.5">Book Phoenix &apos;99 Hall or Smart Lecture Hall for seminars, club meetings, and project reviews</p>
      </div>

      {/* Available Halls Overview (2 Halls) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {classrooms.map((c) => (
          <div
            key={c.id}
            onClick={() => c.is_available && setForm((f) => ({ ...f, classroomId: c.id }))}
            className={`bg-white rounded-2xl border p-4 shadow-card cursor-pointer transition ${
              form.classroomId === c.id ? 'border-brand ring-2 ring-brand/15' : 'border-slate-100 hover:border-brand/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-sm text-slateDark">{c.name}</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                c.is_available ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'
              }`}>
                {c.is_available ? 'Available' : 'Unavailable'}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              {c.building} &bull; {c.floor} &bull; {c.capacity} seats
            </p>
            <p className="text-[11px] text-brand font-semibold mt-1">{c.equipment}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><Building2 className="w-4 h-4" /></span>
            Request Classroom
          </h3>

          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Classroom</label>
            <select
              value={form.classroomId}
              onChange={(e) => setForm({ ...form, classroomId: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-appBg border border-slate-200 text-xs font-semibold"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id} disabled={!c.is_available}>
                  {c.room_code} — {c.name} ({c.capacity} seats) {!c.is_available ? '[Unavailable]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Date</label>
            <input
              type="date"
              required
              value={form.bookingDate}
              onChange={(e) => setForm({ ...form, bookingDate: e.target.value })}
              className="w-full h-10 px-3 rounded-xl bg-appBg border border-slate-200 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">Start Time</label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-appBg border border-slate-200 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">End Time</label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full h-10 px-3 rounded-xl bg-appBg border border-slate-200 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Booking Purpose</label>
            <textarea
              required
              rows={2}
              placeholder="e.g. CSE Coding Club Technical Session"
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-appBg border border-slate-200 text-xs"
            />
          </div>

          {msg && (
            <p className={`text-xs font-bold p-3 rounded-2xl ${
              msg.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
            }`}>
              {msg.text}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
          >
            Submit Booking Request
          </button>
        </form>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center"><CalendarCheck className="w-4 h-4" /></span>
            Booking Requests &amp; Approved Schedule
          </h3>
          <div className="space-y-3">
            {bookings.length === 0 ? (
              <p className="text-xs text-gray-400 py-6 text-center">No classroom bookings yet.</p>
            ) : (
              bookings.map((b) => (
                <div key={b.id} className="p-4 rounded-2xl bg-appBg border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-xs text-slateDark">{b.room_code} — {b.classroom_name}</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        b.status === 'Approved' ? 'bg-emerald-50 text-emerald-600' :
                        b.status === 'Pending' ? 'bg-amber-50 text-amber-600' :
                        b.status === 'Rejected' ? 'bg-rose-50 text-rose-500' : 'bg-slate-100 text-gray-500'
                      }`}>
                        {b.status === 'Approved'
                          ? 'Already Approved'
                          : b.status === 'Pending'
                          ? 'Already Booked (Pending)'
                          : b.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">{b.purpose}</p>
                    <p className="text-[11px] text-gray-400 mt-1 font-medium">
                      {b.booking_date} &bull; {b.start_time} - {b.end_time} &bull; {b.requester_name}
                    </p>
                  </div>

                  {b.status === 'Pending' && b.is_mine && (
                    <button
                      type="button"
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 self-start"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Cancel
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
