import React, { useEffect, useState } from 'react';
import { Check, X, Building2, AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import api from '../../services/api';

function hasTimeOverlap(startA, endA, startB, endB) {
  return startA && endA && startB && endB && startA < endB && endA > startB;
}

export default function BookingManagement() {
  const [bookings, setBookings] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState({
    classroomId: '',
    bookingDate: new Date().toISOString().slice(0, 10),
    startTime: '14:00',
    endTime: '15:30',
    purpose: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleting, setDeleting] = useState(false);

  const loadAll = async () => {
    const [bRes, cRes] = await Promise.all([api.get('/bookings'), api.get('/bookings/classrooms')]);
    const list = bRes.data.bookings || [];
    setBookings(list);
    setSelectedIds((prev) => prev.filter((id) => list.some((b) => b.id === id)));
    const rooms = cRes.data.classrooms || [];
    setClassrooms(rooms);
    if (rooms.length && !form.classroomId) {
      setForm((f) => ({ ...f, classroomId: rooms[0].id }));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Live check for Staff Direct Booking form
  const formConflicts = bookings.filter(
    (b) =>
      b.classroom_id === form.classroomId &&
      b.booking_date === form.bookingDate &&
      ['Approved', 'Pending'].includes(b.status) &&
      hasTimeOverlap(form.startTime, form.endTime, b.start_time, b.end_time)
  );
  const formApprovedConflict = formConflicts.find((b) => b.status === 'Approved');
  const formPendingConflict = formConflicts.find((b) => b.status === 'Pending');
  const formConflict = formApprovedConflict || formPendingConflict || null;

  const handleStaffBook = async (e) => {
    e.preventDefault();
    setNotice(null);
    if (form.startTime >= form.endTime) {
      return setNotice({ type: 'error', text: 'End time must be after start time.' });
    }
    if (formConflict) {
      const label = formConflict.status === 'Approved' ? 'Already Approved' : 'Already Booked';
      return setNotice({
        type: 'error',
        text: `${label} for ${formConflict.booking_date} (${formConflict.start_time} - ${formConflict.end_time}).`,
      });
    }
    setSubmitting(true);
    try {
      await api.post('/bookings', form);
      setForm((f) => ({ ...f, purpose: '' }));
      setNotice({ type: 'success', text: 'Hall booked & automatically approved for staff.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Booking failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (booking, status) => {
    const reviewNote = window.prompt(`Optional note for ${status}:`) || '';
    setNotice(null);
    try {
      await api.patch(`/bookings/${booking.id}/status`, { status, reviewNote });
      setNotice({ type: 'success', text: `Booking marked ${status}.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Action failed.' });
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const allSelected = bookings.length > 0 && selectedIds.length === bookings.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(bookings.map((b) => b.id));
    }
  };

  const handleDeleteOne = async (booking) => {
    if (!window.confirm(`Delete booking for ${booking.room_code} on ${booking.booking_date} (${booking.start_time}-${booking.end_time})?`)) {
      return;
    }
    setDeleting(true);
    setNotice(null);
    try {
      await api.delete(`/bookings/${booking.id}`);
      setSelectedIds((prev) => prev.filter((id) => id !== booking.id));
      setNotice({ type: 'success', text: 'Booking deleted.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete booking.' });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected booking(s)?`)) return;
    setDeleting(true);
    setNotice(null);
    try {
      const { data } = await api.post('/bookings/bulk-delete', { ids: selectedIds });
      setSelectedIds([]);
      setNotice({ type: 'success', text: data.message });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete selected bookings.' });
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAll = async () => {
    if (bookings.length === 0) return;
    if (!window.confirm(`Delete ALL ${bookings.length} classroom booking requests & history?`)) return;
    setDeleting(true);
    setNotice(null);
    try {
      const { data } = await api.post('/bookings/bulk-delete', { deleteAll: true });
      setSelectedIds([]);
      setNotice({ type: 'success', text: data.message });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete all bookings.' });
    } finally {
      setDeleting(false);
    }
  };

  const findSlotConflictForRow = (row) => {
    const overlapping = bookings.filter(
      (other) =>
        other.id !== row.id &&
        other.classroom_id === row.classroom_id &&
        other.booking_date === row.booking_date &&
        hasTimeOverlap(row.start_time, row.end_time, other.start_time, other.end_time)
    );
    return {
      approved: overlapping.find((o) => o.status === 'Approved') || null,
      pending: overlapping.find((o) => o.status === 'Pending') || null,
    };
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Smart Classroom Booking Approval</h1>
        <p className="text-xs text-gray-400 mt-0.5">Book halls, approve or reject student requests, and detect same-date/time conflicts automatically</p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold border ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-600 border-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {classrooms.map((c) => (
          <div
            key={c.id}
            onClick={() => c.is_available && setForm((f) => ({ ...f, classroomId: c.id }))}
            className={`bg-white rounded-2xl border p-4 shadow-card cursor-pointer transition ${
              form.classroomId === c.id ? 'border-brand ring-2 ring-brand/15' : 'border-slate-100 hover:border-brand/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-brand text-xs">{c.room_code}</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${c.is_available ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}>
                {c.is_available ? 'Available' : 'Maintenance'}
              </span>
            </div>
            <p className="font-bold text-xs text-slateDark mt-1.5">{c.name}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">{c.capacity} seats &bull; Geofence {c.geofence_radius}m</p>
          </div>
        ))}
      </div>

      {/* Staff Direct Booking Form with Real-time Conflict Check */}
      <form onSubmit={handleStaffBook} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
              <Plus className="w-4 h-4" />
            </span>
            Book Classroom (Staff Direct Approval)
          </h3>
          {form.classroomId && form.bookingDate && form.startTime < form.endTime && (
            formConflict ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-600 text-[11px] font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                {formConflict.status === 'Approved'
                  ? `Already Approved (${formConflict.start_time} - ${formConflict.end_time})`
                  : `Already Booked / Pending (${formConflict.start_time} - ${formConflict.end_time})`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Slot Available
              </span>
            )
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <select
            value={form.classroomId}
            onChange={(e) => setForm({ ...form, classroomId: e.target.value })}
            className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold"
          >
            {classrooms.map((c) => (
              <option key={c.id} value={c.id} disabled={!c.is_available}>
                {c.room_code} — {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={form.bookingDate}
            onChange={(e) => setForm({ ...form, bookingDate: e.target.value })}
            className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              required
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              className="h-10 px-2.5 rounded-xl bg-appBg border border-slate-200"
            />
            <input
              type="time"
              required
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              className="h-10 px-2.5 rounded-xl bg-appBg border border-slate-200"
            />
          </div>
          <input
            required
            placeholder="Booking purpose..."
            value={form.purpose}
            onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
          />
          <button
            type="submit"
            disabled={submitting || Boolean(formConflict)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab disabled:opacity-50 transition"
          >
            {formConflict
              ? formConflict.status === 'Approved'
                ? 'Already Approved'
                : 'Already Booked'
              : submitting
              ? 'Booking...'
              : 'Book & Approve'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><Building2 className="w-4 h-4" /></span>
            Classroom Booking Requests &amp; History ({bookings.length})
          </h3>
          {bookings.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-appBg border border-slate-200 font-bold text-slateDark cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300 text-brand focus:ring-brand"
                />
                Select All
              </label>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteSelected}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-bold shadow-sm transition disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedIds.length})
                </button>
              )}
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAll}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200 font-bold transition disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Select All Delete
              </button>
            </div>
          )}
        </div>
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No booking requests yet.</p>
          ) : (
            bookings.map((b) => {
              const conflicts = b.status === 'Pending' ? findSlotConflictForRow(b) : { approved: null, pending: null };
              const hasApprovedConflict = Boolean(conflicts.approved);
              const isSelected = selectedIds.includes(b.id);

              return (
                <div
                  key={b.id}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    isSelected ? 'bg-rose-50/40 border-rose-200' : 'bg-appBg border-slate-100'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectOne(b.id)}
                      aria-label={`Select booking ${b.room_code} ${b.booking_date}`}
                      className="mt-1 rounded border-slate-300 text-brand focus:ring-brand shrink-0 cursor-pointer"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-xs text-slateDark">{b.room_code} ({b.booking_date})</span>
                        <span className="text-xs font-bold text-brand">{b.start_time} - {b.end_time}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          b.status === 'Approved' ? 'bg-emerald-50 text-emerald-600' :
                          b.status === 'Pending' ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-500'
                        }`}>
                          {b.status === 'Approved' ? 'Already Approved' : b.status}
                        </span>

                        {hasApprovedConflict && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-600 text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> Already Approved ({conflicts.approved.start_time}-{conflicts.approved.end_time})
                          </span>
                        )}
                        {!hasApprovedConflict && conflicts.pending && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                            <AlertTriangle className="w-3 h-3" /> Already Booked ({conflicts.pending.start_time}-{conflicts.pending.end_time})
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{b.purpose}</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">Requested by: {b.requester_name} ({b.requester_role})</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {b.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          disabled={hasApprovedConflict}
                          onClick={() => handleAction(b, 'Approved')}
                          title={hasApprovedConflict ? 'Another booking is already approved for this date & time' : 'Approve request'}
                          className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold disabled:opacity-45"
                        >
                          <Check className="w-3.5 h-3.5" /> {hasApprovedConflict ? 'Already Approved' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAction(b, 'Rejected')}
                          className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => handleDeleteOne(b)}
                      title="Delete booking"
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
