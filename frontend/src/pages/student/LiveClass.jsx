import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Play, ChevronLeft, ChevronRight, Download, LogOut, CheckCircle2, Clock,
  AlertCircle, Lock, RefreshCw, AlertTriangle, Minimize2, Maximize2,
} from 'lucide-react';
import api, { getFileUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LiveSlideStage from '../../components/LiveSlideStage';

function StudentStatusBadge({ myState }) {
  if (!myState) return null;
  const {
    exit_status: exitStatus,
    exit_attempts: attempts = 0,
    rejoin_locked: locked,
    rejoin_status: rejoinStatus,
  } = myState;

  if (locked) {
    if (rejoinStatus === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
          <Clock className="w-3 h-3" /> Rejoin Request Pending Staff Approval
        </span>
      );
    }
    if (rejoinStatus === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-bold">
          <Lock className="w-3 h-3" /> Rejoin Rejected by Staff (Locked)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-bold">
        <Lock className="w-3 h-3" /> Locked (3rd Exit) — Staff Approval Required
      </span>
    );
  }
  if (exitStatus === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-600 text-[10px] font-bold">
        <Clock className="w-3 h-3" /> Exit Pending Staff Approval
      </span>
    );
  }
  if (exitStatus === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-bold">
        <CheckCircle2 className="w-3 h-3" /> Exit Approved by Staff
      </span>
    );
  }
  if (attempts === 1) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
        <AlertTriangle className="w-3 h-3" /> Warning: 1st Attempt Used (1 Left)
      </span>
    );
  }
  if (attempts === 2) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-bold">
        <AlertTriangle className="w-3 h-3" /> Final Warning: 2nd Attempt Used
      </span>
    );
  }
  return null;
}

export default function StudentLiveClass() {
  const { user, setMinimizedLiveClass } = useAuth();
  const [classes, setClasses] = useState([]);
  const [activeClass, setActiveClass] = useState(null);
  const [participantState, setParticipantState] = useState(null);
  const [currentSlide, setCurrentSlide] = useState(1);
  const [banner, setBanner] = useState(null);
  const [warningPopup, setWarningPopup] = useState(null);
  const [reenterTrigger, setReenterTrigger] = useState(0);
  const [requestingExit, setRequestingExit] = useState(false);
  const [requestingRejoin, setRequestingRejoin] = useState(false);
  const socketRef = useRef(null);
  const lastAttemptTsRef = useRef(0);
  const pendingJoinIdsRef = useRef(new Set());
  const pendingRejoinIdsRef = useRef(new Set());
  const activeClassRef = useRef(null);

  useEffect(() => {
    activeClassRef.current = activeClass;
  }, [activeClass]);

  const connectAndSyncClass = (joinedClass, pState) => {
    pendingJoinIdsRef.current.delete(joinedClass.id);
    pendingRejoinIdsRef.current.delete(joinedClass.id);
    setActiveClass(joinedClass);
    setParticipantState(pState);
    setCurrentSlide(joinedClass.current_slide || 1);
    setMinimizedLiveClass(null);

    socketRef.current?.emit('join-live-class', {
      liveClassId: joinedClass.id,
      studentId: user?.profile?.id,
      role: 'student',
      userName: user?.fullName,
    });
  };

  const loadClasses = async () => {
    const { data } = await api.get('/live-classes');
    const list = data.classes || [];
    setClasses(list);

    list.forEach((c) => {
      const st = c.myState;
      if (activeClassRef.current && activeClassRef.current.id === c.id) {
        setActiveClass((prev) => {
          if (!prev || prev.id !== c.id) return prev;
          return { ...prev, current_slide: c.current_slide, status: c.status, myState: st };
        });
        setCurrentSlide((prevSlide) => (prevSlide !== c.current_slide ? c.current_slide : prevSlide));
        if (st) setParticipantState(st);

        if (c.status === 'ended') {
          setWarningPopup(null);
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        } else if (st?.exit_status === 'approved') {
          setWarningPopup(null);
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          setActiveClass(null);
          setMinimizedLiveClass(null);
          setBanner({
            type: 'success',
            text: 'Staff approved your exit request. Your live class session has officially ended.',
          });
        }
      }

      if (st?.join_status === 'pending' && c.status === 'live') {
        pendingJoinIdsRef.current.add(c.id);
      } else if (
        pendingJoinIdsRef.current.has(c.id) &&
        st?.join_status === 'approved' &&
        c.status === 'live' &&
        !activeClassRef.current
      ) {
        setBanner({
          type: 'success',
          text: `Staff approved your join request for "${c.title}"! Joining live class automatically...`,
        });
        connectAndSyncClass(c, st);
      }

      if (st?.rejoin_status === 'pending' && c.status === 'live') {
        pendingRejoinIdsRef.current.add(c.id);
      } else if (
        pendingRejoinIdsRef.current.has(c.id) &&
        st?.rejoin_status === 'approved' &&
        !st?.rejoin_locked &&
        c.status === 'live' &&
        !activeClassRef.current
      ) {
        setBanner({
          type: 'success',
          text: `Staff approved your rejoin request for "${c.title}"! Rejoining live class automatically...`,
        });
        connectAndSyncClass(c, st);
      }
    });
  };

  useEffect(() => {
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

    socket?.on('sync-state', ({ liveClassId, currentSlide: srvSlide, status }) => {
      setActiveClass((prev) => {
        if (!prev || prev.id !== liveClassId) return prev;
        return { ...prev, current_slide: srvSlide, status };
      });
      setCurrentSlide(srvSlide);
    });

    socket?.on('slide-changed', ({ liveClassId, currentSlide: newSlide }) => {
      setActiveClass((prev) => {
        if (!prev || prev.id !== liveClassId) return prev;
        return { ...prev, current_slide: newSlide };
      });
      setCurrentSlide(newSlide);
    });

    socket?.on('class-status-changed', ({ liveClassId, status }) => {
      setActiveClass((prev) => (prev && prev.id === liveClassId ? { ...prev, status } : prev));
      if (status === 'ended') {
        setWarningPopup(null);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      }
      loadClasses();
    });

    socket?.on('exit-decision', ({ liveClassId, studentId, decision, participantState: updatedState }) => {
      if (studentId !== user?.profile?.id) return;
      setParticipantState(updatedState);
      if (decision === 'approved') {
        setWarningPopup(null);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        setActiveClass(null);
        setMinimizedLiveClass(null);
        setBanner({
          type: 'success',
          text: 'Staff approved your exit request. Your live class session has officially ended.',
        });
      } else {
        setBanner({
          type: 'error',
          text: 'Staff rejected your exit request. Please remain in the active live class.',
        });
        setActiveClass((prev) => (prev && prev.id === liveClassId ? { ...prev, myState: updatedState } : prev));
      }
      loadClasses();
    });

    socket?.on('join-decision', ({ liveClassId, studentId, decision, participantState: updatedState, liveClass: approvedClass }) => {
      if (studentId !== user?.profile?.id) return;
      setParticipantState(updatedState);
      if (decision === 'approved' && approvedClass) {
        setBanner({
          type: 'success',
          text: 'Staff approved your join request! Entering live class automatically...',
        });
        connectAndSyncClass(approvedClass, updatedState);
      } else if (decision === 'rejected') {
        pendingJoinIdsRef.current.delete(liveClassId);
        setBanner({
          type: 'error',
          text: 'Staff rejected your live class join request.',
        });
      }
      loadClasses();
    });

    socket?.on('rejoin-decision', ({ liveClassId, studentId, decision, participantState: updatedState, liveClass: approvedClass }) => {
      if (studentId !== user?.profile?.id) return;
      setParticipantState(updatedState);
      if (decision === 'approved') {
        if (approvedClass) {
          setBanner({
            type: 'success',
            text: 'Staff approved your rejoin request! Joining live class automatically...',
          });
          connectAndSyncClass(approvedClass, updatedState);
        } else {
          setBanner({
            type: 'success',
            text: 'Staff approved your rejoin request! Click "Join Class" to re-enter in fullscreen.',
          });
        }
      } else {
        pendingRejoinIdsRef.current.delete(liveClassId);
        setBanner({
          type: 'error',
          text: 'Staff rejected your rejoin request. Direct rejoining remains blocked.',
        });
      }
      loadClasses();
    });

    loadClasses();

    let pollInFlight = false;
    const pollTimer = setInterval(async () => {
      if (document.hidden || pollInFlight) return;
      if (
        activeClassRef.current ||
        pendingJoinIdsRef.current.size > 0 ||
        pendingRejoinIdsRef.current.size > 0
      ) {
        pollInFlight = true;
        try {
          await loadClasses();
        } finally {
          pollInFlight = false;
        }
      }
    }, 3000);

    return () => {
      clearInterval(pollTimer);
      socket?.disconnect();
    };
  }, [user?.profile?.id]);

  const recordViolationAttempt = async (type = 'exit_fullscreen') => {
    if (!activeClass || activeClass.status !== 'live') return;
    const now = Date.now();
    if (now - lastAttemptTsRef.current < 1000) return; // Prevent double-counting Esc + visibility shift
    lastAttemptTsRef.current = now;

    try {
      const { data } = await api.post(`/live-classes/${activeClass.id}/exit-attempt`, { type });
      setParticipantState(data.participantState);
      loadClasses();

      if (data.locked) {
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        }
        setWarningPopup(null);
        setActiveClass(null);
        setBanner({ type: 'error', text: data.message });
      } else {
        // Keep the student IN the active class session and immediately display the Exit Attempt Warning Popup
        setWarningPopup({
          title: data.warningType === 'final_warning' ? 'Final Exit Attempt Warning' : 'Exit Attempt Warning',
          attempt: data.attempt,
          warningType: data.warningType,
          message: data.message,
        });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Could not record exit attempt.' });
    }
  };

  // Detect browser/tab minimize or switching away while in an active live class
  useEffect(() => {
    if (!activeClass || activeClass.status !== 'live') return;
    const onVisibility = () => {
      if (document.hidden) {
        recordViolationAttempt('minimize');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [activeClass?.id, activeClass?.status]);

  const handleJoinClass = async (cls) => {
    setBanner(null);
    setWarningPopup(null);
    try {
      const { data } = await api.post(`/live-classes/${cls.id}/join`);
      if (data.pendingApproval) {
        pendingJoinIdsRef.current.add(cls.id);
        setParticipantState(data.participantState);
        setBanner({ type: 'info', text: data.message });
        loadClasses();
        return;
      }
      connectAndSyncClass(data.liveClass, data.participantState);
      loadClasses();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.error || 'Could not join live class',
      });
      loadClasses();
    }
  };

  const handleRequestRejoin = async (classId) => {
    const reason = window.prompt('Enter reason to request Staff approval to rejoin the class:') ?? '';
    setRequestingRejoin(true);
    setBanner(null);
    try {
      const { data } = await api.post(`/live-classes/${classId}/request-rejoin`, { reason });
      setParticipantState(data.participantState);
      setBanner({ type: 'info', text: data.message });
      await loadClasses();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.error || 'Could not submit rejoin request.',
      });
    } finally {
      setRequestingRejoin(false);
    }
  };

  const handleRequestFormalExit = async (classId) => {
    const reason = window.prompt('Optional reason for requesting formal Staff exit approval:') ?? '';
    setRequestingExit(true);
    try {
      const { data } = await api.post(`/live-classes/${classId}/request-exit`, { reason });
      setParticipantState(data.participantState);
      setBanner({ type: 'info', text: data.message });
      loadClasses();
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.error || 'Could not submit exit request' });
    } finally {
      setRequestingExit(false);
    }
  };

  const goEndedSlide = (num) => {
    if (!activeClass || activeClass.status === 'live') return;
    const clamped = Math.max(1, Math.min(num, activeClass.total_slides || 1));
    setCurrentSlide(clamped);
  };

  const attemptsUsed = Number(participantState?.exit_attempts || 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">PPT Live Class</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          Opens in fullscreen mode. Exiting fullscreen or minimizing triggers an Exit Attempt Warning Popup and keeps you in the active class.
        </p>
      </div>

      {banner && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border flex items-start gap-2.5 ${
            banner.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : banner.type === 'warning'
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : banner.type === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-300'
              : 'bg-brandSoft text-brand border-indigo-200'
          }`}
        >
          {banner.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          ) : banner.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Active Live Class Presentation Screen (Automatically Opens in Fullscreen) */}
      {activeClass && (
        <LiveSlideStage
          liveClass={activeClass}
          slideNumber={activeClass.status === 'live' ? activeClass.current_slide || currentSlide : currentSlide}
          initialFullscreen={true}
          keepFullscreenOnAttempt={activeClass.status === 'live'}
          reenterTrigger={reenterTrigger}
          onExitFullscreen={
            activeClass.status === 'live'
              ? () => recordViolationAttempt('exit_fullscreen')
              : () => setActiveClass(null)
          }
          headerExtra={
            <>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                Synced Live &bull; Fullscreen
              </span>
              <StudentStatusBadge myState={participantState} />
            </>
          }
          topActions={
            activeClass.status === 'live' ? (
              <>
                <span className="px-3 py-1.5 rounded-full bg-white/10 text-amber-200 text-[11px] font-bold">
                  Exit/Minimize Attempts: {attemptsUsed} / 2
                </span>
                <button
                  type="button"
                  onClick={() => recordViolationAttempt('minimize')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slateDark text-xs font-extrabold transition"
                >
                  <Minimize2 className="w-3.5 h-3.5" /> Minimize
                </button>
                <button
                  type="button"
                  disabled={requestingExit || participantState?.exit_status === 'pending'}
                  onClick={() => handleRequestFormalExit(activeClass.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold disabled:opacity-55 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {participantState?.exit_status === 'pending' ? 'Exit Request Pending Staff Approval' : 'Request Exit (Compulsory)'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  if (document.fullscreenElement) {
                    await document.exitFullscreen().catch(() => {});
                  }
                  setActiveClass(null);
                }}
                className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
              >
                Close Review
              </button>
            )
          }
          footerControls={
            activeClass.status === 'live' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-100 font-semibold">
                <span>Live slide automatically controlled by Staff ({activeClass.staff_name})</span>
                <span>
                  Slide {activeClass.current_slide || currentSlide} of {activeClass.total_slides}
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => goEndedSlide(currentSlide - 1)}
                  disabled={currentSlide <= 1}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <span className="text-xs text-indigo-100 font-semibold">
                  Ended Session Review &bull; Slide {currentSlide}/{activeClass.total_slides}
                </span>
                <button
                  type="button"
                  onClick={() => goEndedSlide(currentSlide + 1)}
                  disabled={currentSlide >= activeClass.total_slides}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold disabled:opacity-40"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )
          }
          overlay={
            warningPopup && (
              <div className="absolute inset-0 z-50 bg-slateDark/80 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-white text-slateDark rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        warningPopup.warningType === 'final_warning'
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      <AlertTriangle className="w-6 h-6" />
                    </span>
                    <div>
                      <h3 className="font-extrabold text-base text-slateDark">{warningPopup.title}</h3>
                      <p className="text-[11px] font-bold text-gray-400">
                        Attempt {warningPopup.attempt} of 2 Recorded
                      </p>
                    </div>
                  </div>

                  <p className="text-xs font-semibold text-gray-600 leading-relaxed bg-appBg p-3.5 rounded-2xl border border-slate-100">
                    {warningPopup.message}
                  </p>

                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setWarningPopup(null);
                        setReenterTrigger((n) => n + 1);
                      }}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
                    >
                      <Maximize2 className="w-3.5 h-3.5" /> Return to Fullscreen Class
                    </button>
                  </div>
                </div>
              </div>
            )
          }
        />
      )}

      {/* Available Live Classes List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {classes.map((cls) => {
          const st = cls.myState;
          const isLocked = Boolean(st?.rejoin_locked) && cls.status === 'live';
          const rejoinPending = st?.rejoin_status === 'pending';
          const cardAttempts = Number(st?.exit_attempts || 0);
          const approvedExit = st?.exit_status === 'approved' && cls.status === 'live';
          const exitPending = st?.exit_status === 'pending' && cls.status === 'live';

          return (
            <div
              key={cls.id}
              className="w-full min-w-0 bg-white rounded-2xl border border-slate-100 p-4 sm:p-5 shadow-card flex flex-col justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      cls.status === 'live'
                        ? 'bg-rose-50 text-rose-500'
                        : cls.status === 'scheduled'
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-appBg text-gray-500'
                    }`}
                  >
                    {cls.status}
                  </span>
                  <span className="text-xs font-mono font-bold text-gray-400">{cls.session_code}</span>
                </div>
                <h3 className="font-extrabold text-sm text-slateDark mt-2 break-words">{cls.title}</h3>
                <p className="text-xs text-gray-400 mt-1 break-words leading-relaxed">
                  {cls.subject_code} — {cls.subject_name} &bull; {cls.staff_name} &bull; {cls.total_slides} slides
                </p>
                {st && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-brand font-bold">
                      Exit Attempts: {cardAttempts} / 3
                    </span>
                    <StudentStatusBadge myState={st} />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {isLocked ? (
                  <button
                    type="button"
                    disabled={requestingRejoin || rejoinPending}
                    onClick={() => handleRequestRejoin(cls.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-card disabled:opacity-60 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {rejoinPending ? 'Rejoin Pending Staff Approval' : 'Request Rejoin Approval'}
                  </button>
                ) : approvedExit ? (
                  <button
                    type="button"
                    disabled
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-100 text-slate-500 text-xs font-bold cursor-not-allowed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Exited (Staff Approved)
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleJoinClass(cls)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {cls.status === 'ended'
                        ? 'View Slides'
                        : st && st.join_status === 'approved'
                        ? 'Return to Class'
                        : 'Join Class'}
                    </button>
                    {cls.status === 'live' && st && (
                      <button
                        type="button"
                        disabled={requestingExit || exitPending}
                        onClick={() => handleRequestFormalExit(cls.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 text-xs font-bold disabled:opacity-60 transition"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        {exitPending ? 'Exit Request Pending' : 'Request Exit'}
                      </button>
                    )}
                  </>
                )}

                {cls.file_path && (
                  <a
                    href={getFileUrl(cls.file_path)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-appBg text-xs font-bold text-slateDark hover:bg-brandSoft hover:text-brand"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Deck
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
