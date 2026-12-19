import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  MapPin, KeyRound, CheckCircle2, AlertTriangle, QrCode, ShieldCheck,
  BookOpen, Building2, Calendar, Clock, LocateFixed, Compass, Info, Camera, Upload, X,
  UserCheck, UserX, Percent, Layers,
} from 'lucide-react';
import api from '../../services/api';
import {
  getAttendanceSessions,
  getMyAttendanceSummary,
  lookupAttendanceSessionByPin,
  lookupAttendanceSessionByQr,
  markStudentAttendance,
} from '../../services/attendanceService';
import DataTable from '../../components/DataTable';

const STUDENT_CAMPUS_PRESETS = [
  { label: 'Annamalai CSE Block', lat: '11.391700', lng: '79.713600' },
  { label: 'Smart Lecture Hall', lat: '11.391700', lng: '79.713600' },
  { label: "Phoenix '99 Hall", lat: '11.391600', lng: '79.713800' },
];

function calculateDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export default function StudentAttendance() {
  const [sessions, setSessions] = useState([]);
  const [summary, setSummary] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);

  const [coords, setCoords] = useState({ lat: '', lng: '', status: '' });
  const [classroomLocation, setClassroomLocation] = useState('');
  const [classrooms, setClassrooms] = useState([]);
  const [showPresets, setShowPresets] = useState(false);
  const [pinCode, setPinCode] = useState('');
  const [pinLookupStatus, setPinLookupStatus] = useState('');
  const [qrToken, setQrToken] = useState('');
  const [qrStatus, setQrStatus] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);

  const [autoDetails, setAutoDetails] = useState({
    subject: '',
    hall: '',
    date: '',
    time: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const loadData = async () => {
    const [sess, my] = await Promise.all([
      getAttendanceSessions(),
      getMyAttendanceSummary(),
    ]);
    setSessions(sess || []);
    setSummary(my);
    const active = (sess || []).find((s) => s.status === 'active' && !s.myRecord);
    if (active && !selectedSession) setSelectedSession(active);
  };

  useEffect(() => {
    loadData();
    api.get('/bookings/classrooms')
      .then((r) => setClassrooms(r.data.classrooms || []))
      .catch(() => {});
  }, []);

  // Automatically look up & populate Subject, Hall, Date, and Time when student enters PIN
  useEffect(() => {
    const trimmed = pinCode.trim();
    if (trimmed.length < 4) {
      setPinLookupStatus('');
      setAutoDetails({ subject: '', hall: '', date: '', time: '' });
      return;
    }

    let cancelled = false;
    setPinLookupStatus('Checking PIN...');
    const timer = setTimeout(async () => {
      try {
        const matched = await lookupAttendanceSessionByPin(trimmed);
        if (cancelled) return;
        setSelectedSession(matched);
        const hallText = matched.hall_label || `${matched.classroom_name} (${matched.room_code})`;
        setAutoDetails({
          subject: matched.subject_label || `${matched.subject_code} — ${matched.subject_name}`,
          hall: hallText,
          date: matched.session_date || '',
          time: matched.time_label || `Period ${matched.period_number}`,
        });
        setClassroomLocation((prev) => prev || hallText);
        setPinLookupStatus(
          matched.myRecord?.status === 'Present'
            ? 'Already marked Present for this session.'
            : 'Session found — Subject, Hall, Date & Time auto-filled.'
        );
      } catch (err) {
        if (cancelled) return;
        setAutoDetails({ subject: '', hall: '', date: '', time: '' });
        setPinLookupStatus(err.response?.data?.error || 'No active session found for this PIN.');
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pinCode]);

  const stopScanner = () => {
    if (scanLoopRef.current) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  };

  const handleDecodedQr = async (rawValue) => {
    const decoded = String(rawValue || '').trim();
    if (!decoded) return;
    stopScanner();
    setQrToken(decoded);
    setQrStatus(`Scanned QR token: ${decoded}`);
    try {
      const matched = await lookupAttendanceSessionByQr(decoded);
      if (matched) {
        setSelectedSession(matched);
        const hallText = matched.hall_label || `${matched.classroom_name} (${matched.room_code})`;
        setAutoDetails({
          subject: matched.subject_label || `${matched.subject_code} — ${matched.subject_name}`,
          hall: hallText,
          date: matched.session_date || '',
          time: matched.time_label || `Period ${matched.period_number}`,
        });
        setClassroomLocation((prev) => prev || hallText);
        setQrStatus('QR matched session — Subject, Hall, Date & Time filled. Enter PIN & Location to submit.');
      }
    } catch {
      // QR stays populated even if lookup fails
    }
  };

  const openQrScanner = async () => {
    setScannerError('');
    setScannerOpen(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScannerError('Camera access is not supported in this browser. Upload a QR image below instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;

      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});

        const tick = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
              handleDecodedQr(code.data);
              return;
            }
          }
          scanLoopRef.current = requestAnimationFrame(tick);
        };
        scanLoopRef.current = requestAnimationFrame(tick);
      }, 100);
    } catch {
      setScannerError('Camera permission denied or unavailable. You can still upload a QR photo below.');
    }
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScannerError('');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'attemptBoth' });
      URL.revokeObjectURL(objectUrl);

      if (code?.data) {
        handleDecodedQr(code.data);
      } else {
        setScannerError('No valid QR code found in the selected image. Try another image or enter the token manually.');
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setScannerError('Could not read the selected image.');
    };
    img.src = objectUrl;
  };

  useEffect(() => {
    return () => {
      if (scanLoopRef.current) cancelAnimationFrame(scanLoopRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const detectLocation = () => {
    setFeedback(null);
    setCoords((c) => ({ ...c, status: 'Detecting live high-accuracy GPS coordinates...' }));
    if (!navigator.geolocation) {
      return setCoords({ lat: '11.391700', lng: '79.713600', status: 'Browser GPS unavailable; loaded Annamalai CSE coords' });
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
          status: `GPS locked (±${Math.round(pos.coords.accuracy)}m)`,
        });
      },
      (err) => {
        const msg =
          err?.code === 1
            ? 'GPS permission denied. Allow location access or pick a campus preset.'
            : err?.code === 3
            ? 'GPS timed out. Retry detection or pick a campus preset.'
            : 'GPS unavailable. Enable location or enter campus coordinates.';
        setCoords({ lat: '', lng: '', status: msg });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!pinCode.trim()) {
      return setFeedback({ type: 'error', text: 'Attendance PIN is mandatory.' });
    }
    if (!coords.lat || !coords.lng) {
      return setFeedback({ type: 'error', text: 'Location Verification is mandatory before submission.' });
    }

    setSubmitting(true);
    try {
      let targetSession = selectedSession;
      if (!targetSession) {
        try {
          targetSession = await lookupAttendanceSessionByPin(pinCode.trim());
          setSelectedSession(targetSession);
        } catch (lookupErr) {
          setFeedback({
            type: 'error',
            text: lookupErr.response?.data?.error || 'No active attendance session found for this PIN.',
          });
          return;
        }
      }

      const res = await markStudentAttendance({
        sessionId: targetSession.id,
        latitude: Number(coords.lat),
        longitude: Number(coords.lng),
        pinCode,
        qrToken,
        classroomLocation: classroomLocation.trim(),
      });
      setFeedback({ type: 'success', text: res.message });
      setPinCode('');
      setQrToken('');
      setClassroomLocation('');
      setAutoDetails({ subject: '', hall: '', date: '', time: '' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Attendance verification failed',
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const activeSessions = sessions.filter((s) => s.status === 'active');

  const hasValidStudentCoords =
    coords.lat !== '' &&
    coords.lng !== '' &&
    Number.isFinite(Number(coords.lat)) &&
    Number.isFinite(Number(coords.lng));

  const hasValidSessionCoords =
    selectedSession &&
    selectedSession.latitude !== null &&
    selectedSession.latitude !== undefined &&
    selectedSession.longitude !== null &&
    selectedSession.longitude !== undefined &&
    Number.isFinite(Number(selectedSession.latitude)) &&
    Number.isFinite(Number(selectedSession.longitude));

  const liveDistanceMeters =
    hasValidStudentCoords && hasValidSessionCoords
      ? calculateDistanceMeters(
          Number(coords.lat),
          Number(coords.lng),
          Number(selectedSession.latitude),
          Number(selectedSession.longitude)
        )
      : null;

  const allowedRadiusMeters = Number(selectedSession?.geofence_radius || 120);
  const isGeofenceUnrestricted = allowedRadiusMeters >= 50000;
  const isWithinGeofence =
    liveDistanceMeters !== null && (isGeofenceUnrestricted || liveDistanceMeters <= allowedRadiusMeters);

  const historyList = summary?.history || [];
  const backendConducted = Number(summary?.overall?.conducted ?? 0);
  const useHistoryFallback = historyList.length > backendConducted;
  const totalPeriods = useHistoryFallback ? historyList.length : backendConducted;
  const totalPresent = useHistoryFallback
    ? historyList.filter((r) => r.status === 'Present').length
    : Number(summary?.overall?.present ?? 0);
  const totalAbsent = useHistoryFallback
    ? totalPeriods - totalPresent
    : Number(summary?.overall?.absent ?? Math.max(0, totalPeriods - totalPresent));
  const attendancePercentage = totalPeriods > 0
    ? Math.round((totalPresent / totalPeriods) * 100)
    : Number(summary?.overall?.percentage ?? 0);
  const lowAttendanceAlert = totalPeriods > 0 ? attendancePercentage < 75 : Boolean(summary?.overall?.lowAttendanceAlert);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">My Attendance & Verification</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          Enter your Attendance PIN to auto-fill Subject, Hall, Date & Time, then verify your GPS Location
        </p>
      </div>

      {lowAttendanceAlert && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-rose-600 text-xs sm:text-sm font-medium shadow-card">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            <strong>Low Attendance Alert:</strong> Overall attendance is {attendancePercentage}% (below 75%).
          </span>
        </div>
      )}

      {/* Active Session Verification Panel */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slateDark">Mark Live Class Attendance</h2>
            <p className="text-xs text-gray-400">Entering the PIN automatically populates Subject, Hall, Date, and Time.</p>
          </div>
          {activeSessions.length > 0 && (
            <select
              value={selectedSession?.id || ''}
              onChange={(e) => setSelectedSession(activeSessions.find((s) => s.id === e.target.value))}
              className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-appBg border border-slate-200 text-xs font-bold text-slateDark"
            >
              {activeSessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subject_code} — {s.subject_name} (Period {s.period_number}, {s.room_code})
                </option>
              ))}
            </select>
          )}
        </div>

        {activeSessions.length === 0 && !selectedSession && (
          <p className="text-xs text-gray-500 px-4 py-2.5 bg-appBg rounded-xl border border-slate-200/70 font-medium">
            No active attendance session is open right now — you can still enter a session PIN or location below once your staff starts class.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step 1: PIN Verification + Auto-filled Subject, Hall, Date, Time */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-extrabold text-sm text-slateDark">Session PIN & Auto-Filled Class Details</h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Enter your 4-digit attendance PIN to automatically populate Subject, Hall, Date, and Time
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-extrabold text-slateDark mb-1.5">
                    Attendance PIN <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Enter 4-digit PIN (e.g. 2026)"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm tracking-widest font-extrabold text-slateDark focus:border-brand focus:outline-none"
                  />
                  {pinLookupStatus && (
                    <p className={`text-[11px] font-bold mt-1.5 ${
                      autoDetails.subject ? 'text-emerald-600' : 'text-amber-600'
                    }`}>
                      {pinLookupStatus}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-extrabold text-slateDark mb-1.5">
                    QR Code Token <span className="text-gray-400 font-semibold">(Optional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center h-11 rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-brand">
                      <span className="w-10 h-full flex items-center justify-center border-r border-slate-200 bg-appBg text-brand shrink-0">
                        <QrCode className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        placeholder="Optional — scan or paste QR token"
                        value={qrToken}
                        onChange={(e) => { setQrToken(e.target.value); setQrStatus(''); }}
                        className="w-full h-full px-3 text-xs font-semibold text-slateDark focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={openQrScanner}
                      className="h-11 px-4 rounded-xl bg-brandSoft hover:bg-brand text-brand hover:text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition"
                    >
                      <Camera className="w-4 h-4" /> Scan QR
                    </button>
                  </div>
                  {qrStatus && (
                    <p className="text-[11px] font-bold text-emerald-600 mt-1.5">{qrStatus}</p>
                  )}
                </div>
              </div>

              {/* Auto-filled Subject, Hall, Date, Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="flex items-center gap-1.5 font-extrabold text-slateDark mb-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-brand" /> Subject
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={autoDetails.subject}
                    placeholder="Auto-filled from PIN"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-appBg text-xs font-bold text-slateDark"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 font-extrabold text-slateDark mb-1.5">
                    <Building2 className="w-3.5 h-3.5 text-brand" /> Hall / Classroom
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={autoDetails.hall}
                    placeholder="Auto-filled from PIN"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-appBg text-xs font-bold text-slateDark"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 font-extrabold text-slateDark mb-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand" /> Date
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={autoDetails.date}
                    placeholder="Auto-filled from PIN"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-appBg text-xs font-bold text-slateDark"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 font-extrabold text-slateDark mb-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand" /> Time
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={autoDetails.time}
                    placeholder="Auto-filled from PIN"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-appBg text-xs font-bold text-slateDark"
                  />
                </div>
              </div>
            </div>

            {/* Step 2: Location-Wise Attendance & Distance Verification */}
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="font-extrabold text-sm text-slateDark">Location-Wise Attendance & Distance Verification</h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {isGeofenceUnrestricted
                        ? `Location verification enabled (unrestricted radius) for ${autoDetails.hall || selectedSession?.room_code || 'Classroom'}`
                        : `Geofenced attendance: Authorized check-in within ${allowedRadiusMeters}m of ${autoDetails.hall || selectedSession?.room_code || 'Classroom'}`}
                    </p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-[11px] font-bold self-start sm:self-center ${
                  coords.lat && coords.lng ? 'bg-emerald-50 text-emerald-600' : 'bg-brandSoft text-brand'
                }`}>
                  {coords.lat && coords.lng ? 'Coordinates Ready' : 'Required'}
                </span>
              </div>

              <div className="p-4 sm:p-5 space-y-4 text-xs">
                <div className="space-y-2.5">
                  <p className="font-extrabold text-slateDark">Set Check-In Attendance Coordinates From:</p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={detectLocation}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab transition"
                    >
                      <LocateFixed className="w-3.5 h-3.5" /> Detect My Live GPS Location
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPresets((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-appBg text-slateDark font-bold transition"
                    >
                      <Building2 className="w-3.5 h-3.5 text-gray-500" /> Campus Landmark Presets
                    </button>
                  </div>

                  {showPresets && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {STUDENT_CAMPUS_PRESETS.map((lm) => (
                        <button
                          key={lm.label}
                          type="button"
                          onClick={() => {
                            setCoords({ lat: lm.lat, lng: lm.lng, status: `Selected preset: ${lm.label}` });
                            setShowPresets(false);
                          }}
                          className="px-3 py-1.5 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white font-bold text-[11px] transition"
                        >
                          {lm.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block font-extrabold text-slateDark">
                    Classroom / Lab Location
                  </label>
                  <div className="flex items-center h-11 rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-brand">
                    <span className="w-10 h-full flex items-center justify-center border-r border-slate-200 bg-appBg text-brand shrink-0">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      placeholder="Enter room number / location (e.g. Room 204, Phoenix '99 Hall)"
                      value={classroomLocation}
                      onChange={(e) => {
                        const val = e.target.value;
                        setClassroomLocation(val);
                        const trimmed = val.trim().toLowerCase();
                        const matchedRoom = classrooms.find(
                          (c) =>
                            `${c.name} (${c.room_code})`.toLowerCase() === trimmed ||
                            c.name.toLowerCase() === trimmed ||
                            c.room_code.toLowerCase() === trimmed
                        );
                        if (matchedRoom?.latitude && matchedRoom?.longitude) {
                          setCoords({
                            lat: Number(matchedRoom.latitude).toFixed(6),
                            lng: Number(matchedRoom.longitude).toFixed(6),
                            status: `Loaded coordinates for ${matchedRoom.name} (${matchedRoom.room_code})`,
                          });
                        } else {
                          const matchedPreset = STUDENT_CAMPUS_PRESETS.find((p) => p.label.toLowerCase() === trimmed);
                          if (matchedPreset) {
                            setCoords({
                              lat: matchedPreset.lat,
                              lng: matchedPreset.lng,
                              status: `Loaded coordinates for ${matchedPreset.label}`,
                            });
                          }
                        }
                      }}
                      className="w-full h-full px-3 text-xs font-semibold text-slateDark focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-extrabold text-slateDark mb-1.5">
                      Latitude Coordinates <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center h-11 rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-brand">
                      <span className="w-10 h-full flex items-center justify-center border-r border-slate-200 bg-appBg text-brand shrink-0">
                        <Compass className="w-4 h-4" />
                      </span>
                      <input
                        type="number"
                        step="any"
                        placeholder="11.391700"
                        value={coords.lat}
                        onChange={(e) => setCoords({ ...coords, lat: e.target.value })}
                        className="w-full h-full px-3 text-xs font-semibold text-slateDark focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-extrabold text-slateDark mb-1.5">
                      Longitude Coordinates <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center h-11 rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-brand">
                      <span className="w-10 h-full flex items-center justify-center border-r border-slate-200 bg-appBg text-brand shrink-0">
                        <Compass className="w-4 h-4" />
                      </span>
                      <input
                        type="number"
                        step="any"
                        placeholder="79.713600"
                        value={coords.lng}
                        onChange={(e) => setCoords({ ...coords, lng: e.target.value })}
                        className="w-full h-full px-3 text-xs font-semibold text-slateDark focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-brandSoft/60 border border-brand/20 space-y-2.5">
                  <div className="flex items-center gap-2 text-brand font-semibold">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>{coords.status || 'Click "Detect My Live GPS Location" to capture your device coordinates.'}</span>
                  </div>
                  {liveDistanceMeters !== null && (
                    <div
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                        isWithinGeofence
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-rose-50 border-rose-200 text-rose-600'
                      }`}
                    >
                      <span>
                        {isGeofenceUnrestricted
                          ? `Distance from classroom: ${liveDistanceMeters}m (Geofence unrestricted)`
                          : `Distance from classroom: ${liveDistanceMeters}m / Allowed: ${allowedRadiusMeters}m`}
                      </span>
                      <span>
                        {isWithinGeofence ? 'Inside Authorized Range' : 'Outside Authorized Range — move closer'}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setCoords({ lat: '11.391700', lng: '79.713600', status: 'Loaded Default: Campus Coordinate (Annamalai University CSE).' })}
                    className="px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-slateDark font-bold hover:border-brand hover:text-brand transition"
                  >
                    Default: Campus Coordinate
                  </button>
                </div>

                {selectedSession?.myRecord?.status === 'Present' && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-2 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Already marked Present for {selectedSession.subject_code} (Period {selectedSession.period_number}).
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              {feedback ? (
                <div className={`px-4 py-2.5 rounded-2xl text-xs font-bold ${
                  feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-600 border border-rose-200'
                }`}>
                  {feedback.text}
                </div>
              ) : <div />}

              <button
                type="submit"
                disabled={submitting || selectedSession?.myRecord?.status === 'Present'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4" />
                {submitting ? 'Verifying Location & PIN...' : 'Verify & Submit Attendance'}
              </button>
            </div>
          </form>
      </div>

      {/* QR Code Scanner Modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-50 bg-slateDark/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-extrabold text-sm text-slateDark">Scan Attendance QR Code</h3>
                  <p className="text-[11px] text-gray-400">Point your camera at the staff screen QR (Optional)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={stopScanner}
                className="p-2 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
                aria-label="Close scanner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative rounded-2xl overflow-hidden bg-slateDark aspect-video flex items-center justify-center">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <canvas ref={canvasRef} className="hidden" />
              <div className="pointer-events-none absolute inset-6 border-2 border-white/60 rounded-2xl" />
            </div>

            {scannerError && (
              <p className="text-xs font-semibold text-amber-600 bg-amber-50 border border-amber-200 rounded-xl p-3">
                {scannerError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-appBg hover:border-brand text-xs font-bold text-slateDark cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-brand" /> Upload QR Image
                <input type="file" accept="image/*" capture="environment" onChange={handleQrImageUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={stopScanner}
                className="px-4 py-2 rounded-full bg-slateDark text-white text-xs font-bold"
              >
                Close Scanner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overall Attendance Summary (2x2 mobile, 4-col desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Total Present</span>
            <p className="text-lg sm:text-xl font-extrabold text-emerald-600 leading-tight mt-0.5">
              {totalPresent}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Total Absent</span>
            <p className="text-lg sm:text-xl font-extrabold text-rose-500 leading-tight mt-0.5">
              {totalAbsent}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-brand flex items-center justify-center shrink-0">
            <Percent className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Attendance %</span>
            <p className={`text-lg sm:text-xl font-extrabold leading-tight mt-0.5 ${
              attendancePercentage < 75 && totalPeriods > 0
                ? 'text-rose-500'
                : 'text-brand'
            }`}>
              {attendancePercentage}%
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-500 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Total Periods</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">
              {totalPeriods}
            </p>
          </div>
        </div>
      </div>

      {/* Date-wise Attendance History */}
      <DataTable
        searchPlaceholder="Filter history by subject or date..."
        data={summary?.history || []}
        columns={[
          { header: 'Date', accessor: 'session_date' },
          { header: 'Period', accessor: 'period_number', render: (r) => `Period ${r.period_number}` },
          { header: 'Subject', accessor: 'subject_name', render: (r) => `${r.subject_code} — ${r.subject_name}` },
          { header: 'Hall', accessor: 'room_code' },
          {
            header: 'Status',
            accessor: 'status',
            render: (r) => (
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                r.status === 'Present' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'
              }`}>
                {r.status}
              </span>
            ),
          },
          {
            header: 'Verification',
            accessor: 'distance_meters',
            render: (r) => (
              <span className="text-xs text-gray-400">
                {r.location_verified ? `GPS (${r.distance_meters ?? 0}m)` : 'No GPS'} • {r.pin_verified ? 'PIN' : '-'} {r.qr_verified ? '• QR' : ''} {r.correction_reason ? '• Corrected' : ''}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
