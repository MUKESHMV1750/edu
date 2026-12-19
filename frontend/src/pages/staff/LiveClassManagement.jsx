import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Play, StopCircle, ChevronLeft, ChevronRight, Users, Copy, Plus, Check, X, Activity, Eye, Trash2, ArrowLeft, ShieldAlert, LogOut,
} from 'lucide-react';
import api from '../../services/api';
import LiveSlideStage from '../../components/LiveSlideStage';

function formatExitStatusLabel(row) {
  if (row.rejoin_locked) {
    if (row.rejoin_status === 'pending') return { text: 'Rejoin Pending', cls: 'bg-amber-50 text-amber-700' };
    if (row.rejoin_status === 'rejected') return { text: 'Rejoin Rejected', cls: 'bg-rose-50 text-rose-600' };
    return { text: 'Locked (3rd Exit)', cls: 'bg-rose-50 text-rose-600' };
  }
  if (row.exit_status === 'pending') return { text: 'Exit Requested', cls: 'bg-amber-50 text-amber-600' };
  if (row.exit_status === 'approved') return { text: 'Exited (Approved)', cls: 'bg-emerald-50 text-emerald-600' };
  if (row.exit_status === 'warning_2') return { text: 'Final Warning (2/2)', cls: 'bg-rose-50 text-rose-600' };
  if (row.exit_status === 'warning_1') return { text: 'Warning (1/2)', cls: 'bg-amber-50 text-amber-600' };
  if (row.rejoin_status === 'approved') return { text: 'Rejoin Approved', cls: 'bg-emerald-50 text-emerald-600' };
  return { text: 'In Class', cls: 'bg-brandSoft text-brand' };
}

export default function LiveClassManagement() {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [activeClass, setActiveClass] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [activities, setActivities] = useState([]);
  const [liveActivityFeed, setLiveActivityFeed] = useState({ activities: [], pendingRequests: [], stats: {} });
  const [form, setForm] = useState({ title: '', subjectId: '', semester: 3, section: 'A', startImmediately: true });
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState(null);
  const [reviewingId, setReviewingId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const socketRef = useRef(null);
  const activeClassRef = useRef(null);

  useEffect(() => {
    activeClassRef.current = activeClass;
  }, [activeClass]);

  const loadAll = async () => {
    const [cRes, sRes, actRes] = await Promise.all([
      api.get('/live-classes'),
      api.get('/department/subjects'),
      api.get('/live-classes/activity'),
    ]);
    setClasses(cRes.data.classes || []);
    const subs = sRes.data.subjects || [];
    setSubjects(subs);
    if (subs.length && !form.subjectId) setForm((f) => ({ ...f, subjectId: subs[0].id }));
    setLiveActivityFeed(actRes.data || { activities: [], pendingRequests: [], stats: {} });
  };

  useEffect(() => {
    loadAll();
    const apiBase = (import.meta.env.VITE_API_URL || '')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api(?:\/health)?$/i, '');
    const isVercelBackend =
      apiBase.includes('.vercel.app') ||
      (typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app'));
    const socket = isVercelBackend
      ? null
      : io(apiBase || undefined, { transports: ['websocket', 'polling'], reconnectionAttempts: 3 });
    socketRef.current = socket;

    socket?.on('participants-updated', ({ liveClassId, participants: list, activities: actList }) => {
      setActiveClass((prev) => {
        if (prev && prev.id === liveClassId) {
          setParticipants(list || []);
          if (actList) setActivities(actList);
        }
        return prev;
      });
      loadAll();
    });

    socket?.on('activity-updated', () => {
      loadAll();
    });

    let pollInFlight = false;
    const pollTimer = setInterval(async () => {
      if (document.hidden || pollInFlight) return;
      pollInFlight = true;
      try {
        await loadAll().catch(() => {});
        if (activeClassRef.current?.id) {
          try {
            const { data } = await api.get(`/live-classes/${activeClassRef.current.id}/participants`);
            setParticipants(data.participants || []);
            setActivities(data.activities || []);
          } catch {
            // ignore transient poll error
          }
        }
      } finally {
        pollInFlight = false;
      }
    }, 4000);

    return () => {
      clearInterval(pollTimer);
      socket?.disconnect();
    };
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setNotice(null);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('file', file);
      const { data } = await api.post('/live-classes', fd);
      setForm((f) => ({ ...f, title: '' }));
      setFile(null);
      setNotice({ type: 'success', text: `Live class "${data.liveClass.title}" created.` });
      await loadAll();
      openPresenter(data.liveClass);
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not create live class' });
    }
  };

  const openPresenter = async (cls) => {
    setActiveClass(cls);
    socketRef.current?.emit('join-live-class', { liveClassId: cls.id, role: 'staff', userName: 'Presenter' });
    const { data } = await api.get(`/live-classes/${cls.id}/participants`);
    setParticipants(data.participants || []);
    setActivities(data.activities || []);
  };

  const changeSlide = async (num) => {
    if (!activeClass) return;
    const clamped = Math.max(1, Math.min(num, activeClass.total_slides || 1));
    await api.post(`/live-classes/${activeClass.id}/slide`, { slideNumber: clamped });
    socketRef.current?.emit('staff-change-slide', { liveClassId: activeClass.id, slideNumber: clamped });
    setActiveClass((prev) => ({ ...prev, current_slide: clamped }));
  };

  const toggleStatus = async (cls, action) => {
    await api.post(`/live-classes/${cls.id}/${action}`);
    await loadAll();
    if (activeClass?.id === cls.id) {
      setActiveClass((p) => ({ ...p, status: action === 'start' ? 'live' : 'ended' }));
    }
    setNotice({
      type: 'success',
      text: action === 'start' ? `Session "${cls.title}" started.` : `Session "${cls.title}" ended.`,
    });
  };

  const handleDeleteClass = async (cls) => {
    if (!window.confirm(`Delete live class "${cls.title}" (${cls.session_code})? This will remove all participant & activity data for this class.`)) {
      return;
    }
    setDeletingId(cls.id);
    setNotice(null);
    try {
      await api.delete(`/live-classes/${cls.id}`);
      if (activeClass?.id === cls.id) {
        setActiveClass(null);
        setParticipants([]);
        setActivities([]);
      }
      await loadAll();
      setNotice({ type: 'success', text: `Deleted live class "${cls.title}".` });
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete live class.' });
    } finally {
      setDeletingId('');
    }
  };

  const handleExitDecision = async (liveClassId, participantId, decision) => {
    setReviewingId(participantId);
    setNotice(null);
    try {
      const { data } = await api.post(`/live-classes/${liveClassId}/exit-decision`, {
        participantId,
        decision,
      });
      setNotice({ type: 'success', text: data.message });
      if (activeClass?.id === liveClassId) {
        const res = await api.get(`/live-classes/${liveClassId}/participants`);
        setParticipants(res.data.participants || []);
        setActivities(res.data.activities || []);
      }
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to update exit request' });
    } finally {
      setReviewingId('');
    }
  };

  const handleRejoinDecision = async (liveClassId, participantId, decision) => {
    setReviewingId(participantId);
    setNotice(null);
    try {
      const { data } = await api.post(`/live-classes/${liveClassId}/rejoin-decision`, {
        participantId,
        decision,
      });
      setNotice({ type: 'success', text: data.message });
      if (activeClass?.id === liveClassId) {
        const res = await api.get(`/live-classes/${liveClassId}/participants`);
        setParticipants(res.data.participants || []);
        setActivities(res.data.activities || []);
      }
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to review rejoin request' });
    } finally {
      setReviewingId('');
    }
  };

  const copyLink = (cls) => {
    const link = `${window.location.origin}/student/live-class?code=${cls.session_code}`;
    navigator.clipboard?.writeText(link);
    setNotice({ type: 'success', text: `Session link copied: ${link}` });
  };

  const feedStats = liveActivityFeed.stats || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">PPT View &amp; Live Class Management</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          Upload PPT/PPTX/PDF, control synchronized slides in Fullscreen, monitor Student Joins &amp; Activity, and manage sessions
        </p>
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

      {/* VIEW 1: INITIAL LIST MODE (Create Form + Live Classes List Table) */}
      {!activeClass ? (
        <>
          <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <input
          required
          placeholder="Live Class Title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="lg:col-span-2 h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs"
        />
        <select
          value={form.subjectId}
          onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
          className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold"
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} — {s.name}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="1"
            max="8"
            value={form.semester}
            onChange={(e) => setForm({ ...form, semester: e.target.value })}
            className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            placeholder="Sem"
          />
          <input
            value={form.section}
            onChange={(e) => setForm({ ...form, section: e.target.value })}
            className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            placeholder="Batch"
          />
        </div>
        <input
          type="file"
          accept=".ppt,.pptx,.pdf"
          onChange={(e) => setFile(e.target.files?.[0])}
          className="w-full max-w-full min-w-0 text-xs file:mr-2 file:py-2 file:px-3 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab"
        >
          <Plus className="w-4 h-4" /> Create &amp; Launch
        </button>
      </form>

          {/* Compulsory Student Exit Requests & Rejoin Approvals on View 1 */}
          {(liveActivityFeed.pendingRequests?.length > 0 || liveActivityFeed.pendingRejoinRequests?.length > 0) && (
            <div className="bg-white rounded-2xl border border-amber-200 p-4 sm:p-5 shadow-card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <LogOut className="w-4 h-4" />
                  </span>
                  Student Exit Requests (Compulsory Staff Approval)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-bold">
                  {(liveActivityFeed.pendingRequests?.length || 0) + (liveActivityFeed.pendingRejoinRequests?.length || 0)} Pending
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(liveActivityFeed.pendingRequests || []).map((req) => (
                  <div key={req.id} className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">Compulsory Exit Request</span>
                      <p className="font-extrabold text-slateDark mt-1">{req.register_no} — {req.name}</p>
                      <p className="text-gray-500">
                        {req.class_title} ({req.subject_code}) &bull; Attempt <strong>{req.exit_attempts || 1}/2</strong>
                      </p>
                      {req.exit_reason && <p className="text-[11px] text-gray-500 mt-0.5">Reason: {req.exit_reason}</p>}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={reviewingId === req.id}
                        onClick={() => handleExitDecision(req.live_class_id, req.id, 'approved')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-60"
                      >
                        <Check className="w-3 h-3" /> Approve Exit
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === req.id}
                        onClick={() => handleExitDecision(req.live_class_id, req.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-60"
                      >
                        <X className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
                {(liveActivityFeed.pendingRejoinRequests || []).map((req) => (
                  <div key={req.id} className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-bold uppercase">Rejoin Request</span>
                      <p className="font-extrabold text-slateDark mt-1">{req.register_no} — {req.name}</p>
                      <p className="text-gray-500">{req.class_title} ({req.subject_code}) &bull; {req.exit_attempts || 3}/3 attempts</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={reviewingId === req.id}
                        onClick={() => handleRejoinDecision(req.live_class_id, req.id, 'approved')}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-60"
                      >
                        <Check className="w-3 h-3" /> Approve Rejoin
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === req.id}
                        onClick={() => handleRejoinDecision(req.live_class_id, req.id, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-60"
                      >
                        <X className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Classes List Mode Table: View, Session Start, Delete */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base text-slateDark">Live Classes List ({classes.length})</h3>
                <p className="text-xs text-gray-400">Click View to open the live presentation, monitor student joins &amp; activity</p>
              </div>
            </div>

            {classes.length === 0 ? (
              <div className="py-10 text-center bg-appBg rounded-2xl text-xs text-gray-400 font-medium">
                No live classes created yet. Use the form above to launch one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-appBg text-slateDark uppercase font-extrabold">
                    <tr>
                      <th className="px-4 py-3 text-left rounded-l-xl">Live Class &amp; Code</th>
                      <th className="px-4 py-3 text-left">Subject</th>
                      <th className="px-4 py-3 text-left">Sem / Batch</th>
                      <th className="px-4 py-3 text-center">Slides / Joined</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-right rounded-r-xl">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classes.map((cls) => (
                      <tr
                        key={cls.id}
                        onClick={() => openPresenter(cls)}
                        className="hover:bg-appBg/60 cursor-pointer transition"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-extrabold text-slateDark">{cls.title}</p>
                          <p className="text-[11px] font-mono font-bold text-brand mt-0.5">{cls.session_code}</p>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slateDark whitespace-nowrap">
                          {cls.subject_code} — {cls.subject_name}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-gray-500 whitespace-nowrap">
                          Sem {cls.semester} &bull; Batch {cls.section}
                        </td>
                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                          <span className="font-bold text-slateDark">{cls.total_slides} slides</span>
                          <span className="text-gray-400"> &bull; {cls.total_joined} joined</span>
                          {cls.pending_exit_requests > 0 && (
                            <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-50 text-amber-600 text-[10px] font-bold">
                              {cls.pending_exit_requests} Exit Req
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase ${
                            cls.status === 'live'
                              ? 'bg-emerald-50 text-emerald-600'
                              : cls.status === 'scheduled'
                              ? 'bg-amber-50 text-amber-600'
                              : 'bg-slate-200/80 text-slate-600'
                          }`}>
                            {cls.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPresenter(cls)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky-50 text-sky-600 hover:bg-sky-500 hover:text-white font-bold transition"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                            {cls.status !== 'live' ? (
                              <button
                                type="button"
                                onClick={() => toggleStatus(cls, 'start')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white font-bold transition"
                              >
                                <Play className="w-3.5 h-3.5" /> Session Start
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleStatus(cls, 'end')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 hover:bg-amber-500 hover:text-white font-bold transition"
                              >
                                <StopCircle className="w-3.5 h-3.5" /> End
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={deletingId === cls.id}
                              onClick={() => handleDeleteClass(cls)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white font-bold transition disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> {deletingId === cls.id ? 'Deleting...' : 'Delete'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* VIEW 2: DETAIL VIEW AFTER CLICKING VIEW (Presenter + Joined Students + Activity Feed) */
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { setActiveClass(null); setParticipants([]); setActivities([]); }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-slate-200 text-xs font-bold text-slateDark shadow-card hover:bg-brandSoft hover:text-brand transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Live Classes List
            </button>
          </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <LiveSlideStage
              liveClass={activeClass}
              slideNumber={activeClass.current_slide || 1}
              headerExtra={
                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[10px] font-extrabold uppercase">
                  {activeClass.status}
                </span>
              }
              topActions={
                <>
                  <button
                    type="button"
                    onClick={() => copyLink(activeClass)}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" /> Share Link
                  </button>
                  {activeClass.status !== 'ended' ? (
                    <button
                      type="button"
                      onClick={() => toggleStatus(activeClass, 'end')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-xs font-bold"
                    >
                      <StopCircle className="w-3.5 h-3.5" /> End Class
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleStatus(activeClass, 'start')}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-xs font-bold"
                    >
                      <Play className="w-3.5 h-3.5" /> Session Start
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveClass(null)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" /> Close View
                  </button>
                </>
              }
              footerControls={
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => changeSlide(activeClass.current_slide - 1)}
                    disabled={activeClass.current_slide <= 1}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" /> Previous Slide
                  </button>
                  <span className="text-xs text-indigo-100 font-semibold">
                    Slide {activeClass.current_slide} / {activeClass.total_slides} (Synced Live)
                  </span>
                  <button
                    type="button"
                    onClick={() => changeSlide(activeClass.current_slide + 1)}
                    disabled={activeClass.current_slide >= activeClass.total_slides}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold disabled:opacity-40"
                  >
                    Next Slide <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              }
            />
          </div>

          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
              <h4 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><Users className="w-4 h-4" /></span>
                Joined Students ({participants.length})
              </h4>
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {participants.length === 0 ? (
                  <p className="text-xs text-gray-400">No students have joined yet.</p>
                ) : (
                  participants.map((p) => (
                    <div key={p.id} className="p-3 rounded-2xl bg-appBg border border-slate-100 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-slateDark">{p.register_no} — {p.name}</p>
                          <p className="text-gray-400">
                            Exit Attempts: <strong>{p.exit_attempts || 0} / 3</strong>
                          </p>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          p.rejoin_locked
                            ? p.rejoin_status === 'pending'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-600'
                            : p.exit_status === 'approved'
                            ? 'bg-emerald-50 text-emerald-600'
                            : p.exit_status === 'pending'
                            ? 'bg-amber-50 text-amber-600'
                            : p.exit_status === 'rejected' || p.exit_status === 'warning_2'
                            ? 'bg-rose-50 text-rose-500'
                            : p.exit_status === 'warning_1'
                            ? 'bg-amber-50 text-amber-600'
                            : 'bg-brandSoft text-brand'
                        }`}>
                          {p.rejoin_locked
                            ? p.rejoin_status === 'pending'
                              ? 'Rejoin Pending'
                              : p.rejoin_status === 'rejected'
                              ? 'Rejoin Rejected'
                              : 'Locked (3rd Exit)'
                            : p.exit_status === 'approved'
                            ? 'Exited (Approved)'
                            : p.exit_status === 'pending'
                            ? 'Exit Requested'
                            : p.exit_status === 'rejected'
                            ? 'Exit Rejected'
                            : p.exit_status === 'warning_2'
                            ? 'Final Warning (2/2)'
                            : p.exit_status === 'warning_1'
                            ? 'Warning (1/2)'
                            : 'In Class'}
                        </span>
                      </div>

                      {p.rejoin_status === 'pending' && (
                        <div className="pt-1 border-t border-slate-200/70 space-y-2">
                          {p.rejoin_reason && <p className="text-[11px] text-gray-500">Rejoin Reason: {p.rejoin_reason}</p>}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={reviewingId === p.id}
                              onClick={() => handleRejoinDecision(activeClass.id, p.id, 'approved')}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-60"
                            >
                              <Check className="w-3 h-3" /> Approve Rejoin
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === p.id}
                              onClick={() => handleRejoinDecision(activeClass.id, p.id, 'rejected')}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-60"
                            >
                              <X className="w-3 h-3" /> Reject Rejoin
                            </button>
                          </div>
                        </div>
                      )}

                      {p.exit_status === 'pending' && (
                        <div className="pt-1 border-t border-slate-200/70 space-y-2">
                          {p.exit_reason && <p className="text-[11px] text-gray-500">Reason: {p.exit_reason}</p>}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={reviewingId === p.id}
                              onClick={() => handleExitDecision(activeClass.id, p.id, 'approved')}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-60"
                            >
                              <Check className="w-3 h-3" /> Approve Exit
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === p.id}
                              onClick={() => handleExitDecision(activeClass.id, p.id, 'rejected')}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-60"
                            >
                              <X className="w-3 h-3" /> Reject Exit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
              <h4 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"><Activity className="w-4 h-4" /></span>
                Class Activity ({activities.length})
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {activities.length === 0 ? (
                  <p className="text-xs text-gray-400">No join or exit activity yet.</p>
                ) : (
                  activities.map((a) => (
                    <div key={a.id} className="p-2.5 rounded-xl bg-appBg border border-slate-100 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slateDark">{a.register_no} — {a.student_name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          a.activity_type === 'JOINED' ? 'bg-brandSoft text-brand' :
                          a.activity_type === 'EXIT_REQUESTED' ? 'bg-amber-50 text-amber-600' :
                          a.activity_type === 'EXIT_APPROVED' ? 'bg-emerald-50 text-emerald-600' :
                          'bg-rose-50 text-rose-500'
                        }`}>
                          {a.activity_type.replace('_', ' ')}
                        </span>
                      </div>
                      {a.details && <p className="text-gray-500 mt-0.5">{a.details}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      {/* Live PPT Class — Student Joins, Exit Requests & Activity (Shown in View screen) */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
            Live PPT Class — Student Joins, Exit Requests &amp; Activity
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-3 rounded-2xl bg-appBg border border-slate-100">
            <p className="text-[10px] font-bold uppercase text-gray-400">Total Joins</p>
            <p className="text-xl font-extrabold text-brand mt-0.5">{feedStats.totalJoins ?? 0}</p>
          </div>
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-100">
            <p className="text-[10px] font-bold uppercase text-amber-600">Pending Exit Requests</p>
            <p className="text-xl font-extrabold text-amber-600 mt-0.5">{feedStats.pendingExits ?? 0}</p>
          </div>
          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <p className="text-[10px] font-bold uppercase text-emerald-600">Approved Exits</p>
            <p className="text-xl font-extrabold text-emerald-600 mt-0.5">{feedStats.approvedExits ?? 0}</p>
          </div>
          <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-100">
            <p className="text-[10px] font-bold uppercase text-rose-500">Rejected Exits</p>
            <p className="text-xl font-extrabold text-rose-600 mt-0.5">{feedStats.rejectedExits ?? 0}</p>
          </div>
        </div>

        {liveActivityFeed.pendingRejoinRequests?.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-amber-700">Pending Rejoin Approval Requests (After 3rd Exit)</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {liveActivityFeed.pendingRejoinRequests.map((req) => (
                <div key={req.id} className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-extrabold text-slateDark">{req.register_no} — {req.name}</p>
                    <p className="text-gray-500">
                      {req.class_title} ({req.subject_code}) &bull; Exit Attempts: <strong>{req.exit_attempts || 3}/3</strong>
                    </p>
                    {req.rejoin_reason && <p className="text-[11px] text-gray-500 mt-0.5">Reason: {req.rejoin_reason}</p>}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={reviewingId === req.id}
                      onClick={() => handleRejoinDecision(req.live_class_id, req.id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-60"
                    >
                      <Check className="w-3 h-3" /> Approve Rejoin
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === req.id}
                      onClick={() => handleRejoinDecision(req.live_class_id, req.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-60"
                    >
                      <X className="w-3 h-3" /> Reject Rejoin
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {liveActivityFeed.pendingRequests?.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-amber-700">Pending Exit Approval Requests</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {liveActivityFeed.pendingRequests.map((req) => (
                <div key={req.id} className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-extrabold text-slateDark">{req.register_no} — {req.name}</p>
                    <p className="text-gray-500">
                      {req.class_title} ({req.subject_code}) &bull; Attempt <strong>{req.exit_attempts || 1}/2</strong>
                    </p>
                    {req.exit_reason && <p className="text-[11px] text-gray-500 mt-0.5">Reason: {req.exit_reason}</p>}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={reviewingId === req.id}
                      onClick={() => handleExitDecision(req.live_class_id, req.id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold disabled:opacity-60"
                    >
                      <Check className="w-3 h-3" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === req.id}
                      onClick={() => handleExitDecision(req.live_class_id, req.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-60"
                    >
                      <X className="w-3 h-3" /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-extrabold text-slateDark">Recent Activity Feed</p>
          {!liveActivityFeed.activities?.length ? (
            <p className="text-xs text-gray-400">No student join or exit activity recorded yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-52 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-appBg text-gray-500 uppercase font-bold">
                  <tr>
                    <th className="px-3 py-2 text-left">Student</th>
                    <th className="px-3 py-2 text-left">Live Class</th>
                    <th className="px-3 py-2 text-center">Activity</th>
                    <th className="px-3 py-2 text-left">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveActivityFeed.activities.slice(0, 15).map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2 font-bold text-slateDark whitespace-nowrap">
                        {a.register_no} — {a.student_name}
                      </td>
                      <td className="px-3 py-2 text-gray-500 whitespace-nowrap">
                        {a.subject_code} &bull; {a.class_title}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          a.activity_type === 'JOINED' ? 'bg-brandSoft text-brand' :
                          a.activity_type === 'EXIT_REQUESTED' ? 'bg-amber-50 text-amber-600' :
                          a.activity_type === 'EXIT_APPROVED' ? 'bg-emerald-50 text-emerald-600' :
                          'bg-rose-50 text-rose-500'
                        }`}>
                          {a.activity_type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-gray-500">{a.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Live Class Exit & Minimize Attempt Count */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </span>
            Live Class Exit &amp; Minimize Attempt Count
          </h3>
        </div>

        {!liveActivityFeed.studentMonitor?.length ? (
          <p className="text-xs text-gray-400">No student exit or minimize attempts recorded yet.</p>
        ) : (
          <div className="overflow-x-auto max-h-56 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-appBg text-gray-500 uppercase font-bold">
                <tr>
                  <th className="px-3 py-2 text-left">Student</th>
                  <th className="px-3 py-2 text-left">Live Class</th>
                  <th className="px-3 py-2 text-center">Attempt Count</th>
                  <th className="px-3 py-2 text-center">Exit / Session Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveActivityFeed.studentMonitor.map((row) => {
                  const badge = formatExitStatusLabel(row);
                  return (
                    <tr key={row.id}>
                      <td className="px-3 py-2.5 font-bold text-slateDark whitespace-nowrap">
                        {row.register_no} — {row.name}
                      </td>
                      <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">
                        {row.subject_code} &bull; {row.class_title}
                      </td>
                      <td className="px-3 py-2.5 text-center font-extrabold text-slateDark">
                        {row.exit_attempts || 0} / 3
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${badge.cls}`}>
                          {badge.text}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
}
