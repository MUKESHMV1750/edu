import React, { useEffect, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Play, StopCircle, Download, History, Trash2, MapPin, LocateFixed, Building2, Compass, Info,
  KeyRound, PieChart, ExternalLink, Shield, Users, Plus, ChevronDown, ChevronUp, Eye, ArrowLeft, Clock,
  FileText, Printer, X,
} from 'lucide-react';
import api from '../../services/api';
import {
  createAttendanceSession, getAttendanceSessions, closeAttendanceSession, deleteAttendanceSession,
  getAttendanceDashboard, getSessionRecords, correctAttendanceRecord, getAttendanceCorrections,
} from '../../services/attendanceService';
import { downloadBackendExcel } from '../../services/excelService';
import DataTable from '../../components/DataTable';

const CAMPUS_LANDMARKS = [
  { label: 'Annamalai CSE Block', lat: '11.391700', lng: '79.713600', radius: 120 },
  { label: 'Smart Lecture Hall', lat: '11.391700', lng: '79.713600', radius: 120 },
  { label: "Phoenix '99 Hall", lat: '11.391600', lng: '79.713800', radius: 150 },
  { label: 'CSE Lab & Seminar Wing', lat: '11.391850', lng: '79.713450', radius: 100 },
];

export default function AttendanceManagement() {
  const [subjects, setSubjects] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [dashboard, setDashboard] = useState({ rows: [], lowAttendanceAlerts: [] });
  const [selectedSession, setSelectedSession] = useState(null);
  const [sessionRecords, setSessionRecords] = useState([]);
  const [corrections, setCorrections] = useState([]);

  const [mainView, setMainView] = useState('sessions'); // 'sessions' | 'create' | 'reports'
  const [reportTab, setReportTab] = useState('dashboard'); // 'dashboard' | 'corrections'
  const [showAdvancedGps, setShowAdvancedGps] = useState(true);
  const [showPresets, setShowPresets] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [starting, setStarting] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [notice, setNotice] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pdfPreview, setPdfPreview] = useState(null);

  const [filters, setFilters] = useState({ semester: '3', section: 'A', subjectId: '', date: '', month: '' });
  const [form, setForm] = useState({
    subjectId: '',
    classroomId: 'standard',
    customRoomName: '',
    semester: 3,
    section: 'A',
    sessionType: 'Lecture / Theory',
    sessionDate: new Date().toISOString().slice(0, 10),
    periodNumber: 1,
    pinExpiryMinutes: 10,
    geofenceEnabled: true,
    geofenceRadius: 120,
    customLat: '11.391700',
    customLng: '79.713600',
    requireQr: false,
  });

  const loadSetup = async () => {
    try {
      const [subRes, clsRes] = await Promise.all([
        api.get('/department/subjects'),
        api.get('/bookings/classrooms'),
      ]);
      const subs = subRes.data.subjects || [];
      const rooms = clsRes.data.classrooms || [];
      setSubjects(subs);
      setClassrooms(rooms);
      setForm((f) => ({
        ...f,
        subjectId: f.subjectId || subs[0]?.id || '',
      }));
    } catch (err) {
      setNotice({
        type: 'error',
        text: err.response?.data?.error || 'Failed to load subjects and classrooms.',
      });
    }
  };

  const loadData = async () => {
    try {
      const [sess, dash, corr] = await Promise.all([
        getAttendanceSessions(),
        getAttendanceDashboard(filters),
        getAttendanceCorrections(),
      ]);
      const list = sess || [];
      setSessions(list);
      setDashboard(dash);
      setCorrections(corr || []);

      setSelectedSession((prev) => {
        if (prev) {
          return list.find((item) => item.id === prev.id) || prev;
        }
        return null;
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err.response?.data?.error || 'Failed to load attendance data.',
      });
    }
  };

  useEffect(() => {
    loadSetup();
  }, []);

  useEffect(() => {
    loadData();
  }, [filters]);

  useEffect(() => {
    if (mainView !== 'sessions') return;
    setNowMs(Date.now());
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [mainView]);

  useEffect(() => {
    if (!selectedSession?.id) return;
    let cancelled = false;
    let pollInFlight = false;
    const refreshRecords = async () => {
      if (cancelled || pollInFlight || document.hidden) return;
      pollInFlight = true;
      try {
        const data = await getSessionRecords(selectedSession.id);
        if (!cancelled) setSessionRecords(data.records || []);
      } catch {
        // Ignore transient polling failures
      } finally {
        pollInFlight = false;
      }
    };
    refreshRecords();
    if (selectedSession.status !== 'active') return;
    const timer = setInterval(refreshRecords, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [selectedSession?.id, selectedSession?.status]);

  const applyClassroomCoordinates = (roomId) => {
    const room = classrooms.find((c) => c.id === roomId);
    if (!room) {
      setForm((f) => ({
        ...f,
        classroomId: 'standard',
        customLat: '11.391700',
        customLng: '79.713600',
        geofenceRadius: 120,
      }));
      setGpsStatus('Loaded default Annamalai CSE campus coordinates.');
      return;
    }
    setForm((f) => ({
      ...f,
      classroomId: room.id,
      customLat: Number(room.latitude).toFixed(6),
      customLng: Number(room.longitude).toFixed(6),
      geofenceRadius: room.geofence_radius || 120,
    }));
    setGpsStatus(`Loaded coordinates from ${room.name} (${room.room_code}).`);
  };

  const detectFacultyGps = () => {
    setGpsStatus('Detecting faculty live GPS coordinates...');
    if (!navigator.geolocation) {
      setForm((f) => ({ ...f, customLat: '11.391700', customLng: '79.713600' }));
      setGpsStatus('Browser GPS unavailable; loaded Default Campus Coordinate.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          customLat: pos.coords.latitude.toFixed(6),
          customLng: pos.coords.longitude.toFixed(6),
        }));
        setGpsStatus(`Live GPS locked (±${Math.round(pos.coords.accuracy)}m).`);
      },
      (err) => {
        if (err?.code === 1) {
          setGpsStatus('GPS permission denied. Allow location access or pick a landmark preset.');
        } else if (err?.code === 3) {
          setGpsStatus('GPS detection timed out. Retry or pick a landmark preset.');
        } else {
          setGpsStatus('GPS position unavailable. Click "Default: Campus Coordinate" or pick a preset.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const inspectSession = async (sess) => {
    setSelectedSession(sess);
    const data = await getSessionRecords(sess.id);
    setSessionRecords(data.records || []);
  };

  const handleStartSession = async (e) => {
    e.preventDefault();
    setNotice(null);

    if (form.geofenceEnabled) {
      const lat = Number(form.customLat);
      const lng = Number(form.customLng);
      const rad = Number(form.geofenceRadius);
      if (
        form.customLat === '' || form.customLng === '' ||
        !Number.isFinite(lat) || lat < -90 || lat > 90 ||
        !Number.isFinite(lng) || lng < -180 || lng > 180
      ) {
        setShowAdvancedGps(true);
        setNotice({ type: 'error', text: 'Enter valid Latitude and Longitude coordinates (or click Detect My Live GPS Location).' });
        return;
      }
      if (!Number.isFinite(rad) || rad < 1) {
        setShowAdvancedGps(true);
        setNotice({ type: 'error', text: 'Select a valid Geofence Radius (e.g. 5m, 10m, 20m, 30m).' });
        return;
      }
    }

    setStarting(true);
    setNotice(null);
    try {
      const created = await createAttendanceSession(form);
      setSelectedSession(created);
      setMainView('sessions');
      setNotice({ type: 'success', text: `Session started — PIN ${created.pin_code} is now live.` });
      await Promise.all([
        loadData(),
        inspectSession(created).catch(() => {}),
      ]);
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not start attendance session.' });
    } finally {
      setStarting(false);
    }
  };

  const handleCloseSession = async (id) => {
    await closeAttendanceSession(id);
    await loadData();
    if (selectedSession?.id === id) {
      await inspectSession({ ...selectedSession, status: 'closed' });
    }
    setNotice({ type: 'success', text: 'Attendance session closed.' });
  };

  const handleDeleteSession = async (sess) => {
    if (!window.confirm(`Delete session ${sess.subject_code} (Period ${sess.period_number}) on ${sess.session_date}? This will also remove its attendance records.`)) {
      return;
    }
    setDeletingId(sess.id);
    setNotice(null);
    try {
      await deleteAttendanceSession(sess.id);
      if (selectedSession?.id === sess.id) {
        setSelectedSession(null);
        setSessionRecords([]);
      }
      await loadData();
      setNotice({ type: 'success', text: `Deleted session ${sess.subject_code} (P${sess.period_number}).` });
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete session.' });
    } finally {
      setDeletingId('');
    }
  };

  const handleCorrect = async (studentId, newStatus) => {
    if (!selectedSession) return;
    await correctAttendanceRecord({
      sessionId: selectedSession.id,
      studentId,
      status: newStatus,
      reason: 'Staff manual toggle',
    });
    await inspectSession(selectedSession);
    await loadData();
    setNotice({ type: 'success', text: `Updated student status to ${newStatus === 'Present' ? 'Present' : 'Absent'}.` });
  };

  const formatSessionDateTime = (s) => {
    const raw = s.started_at || s.session_date;
    if (!raw) return '-';
    const iso = raw.includes('T') || raw.length <= 10 ? raw : `${raw.replace(' ', 'T')}Z`;
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return s.session_date || '-';
    return dt.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const getRemainingInfo = (sess) => {
    if (!sess || sess.status !== 'active' || !sess.pin_expires_at) {
      return { label: 'Closed', expired: true, urgent: false };
    }
    const diffMs = new Date(sess.pin_expires_at).getTime() - nowMs;
    if (Number.isNaN(diffMs) || diffMs <= 0) {
      return { label: 'Expired (00:00)', expired: true, urgent: true };
    }
    const totalSec = Math.floor(diffMs / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    const formatted = hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
    return {
      label: formatted,
      expired: false,
      urgent: totalSec <= 60,
    };
  };

  const selectedCountdown = getRemainingInfo(selectedSession);
  const totalEnrolled = sessionRecords.length;
  const presentNow = sessionRecords.filter((r) => r.status === 'Present').length;
  const absentNow = Math.max(0, totalEnrolled - presentNow);
  const turnoutPct = totalEnrolled > 0 ? Math.round((presentNow / totalEnrolled) * 100) : 0;

  const buildAttendanceReportPayload = (sessionOverride = null) => {
    const sess = sessionOverride || selectedSession;
    const generatedAt = new Date().toLocaleString('en-IN');

    if (sess) {
      const presentCount = sessionRecords.filter((r) => r.status === 'Present').length;
      const totalCount = sessionRecords.length;
      const absentCount = Math.max(0, totalCount - presentCount);
      const pct = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;

      return {
        title: `Session Attendance Report — ${sess.subject_code}`,
        subtitle: `${sess.subject_name} (Semester ${sess.semester} • Batch ${sess.section})`,
        meta: [
          { label: 'Subject', value: `${sess.subject_code} — ${sess.subject_name}` },
          { label: 'Semester / Batch', value: `Sem ${sess.semester} • Batch ${sess.section}` },
          { label: 'Classroom / Location', value: sess.classroom_name || sess.room_code || '-' },
          { label: 'Date & Period', value: `${sess.session_date} • Period ${sess.period_number}` },
          { label: 'Session PIN / Status', value: `${sess.pin_code} (${sess.status.toUpperCase()})` },
          { label: 'Turnout Summary', value: `${presentCount} Present / ${absentCount} Absent (${pct}%)` },
          { label: 'Generated On', value: generatedAt },
        ],
        columns: ['S.No', 'Roll No', 'Student Name', 'Check-in Time', 'Verification', 'Status'],
        rows: sessionRecords.map((r, idx) => {
          const isPresent = r.status === 'Present';
          const checkIn = r.marked_at
            ? new Date(r.marked_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
            : '-';
          const verif = r.location_verified || r.pin_verified || r.qr_verified
            ? `${r.location_verified ? `GPS ${Math.round(r.distance_meters ?? 0)}m` : '-'} | ${r.pin_verified ? 'PIN' : '-'}${r.qr_verified ? ' | QR' : ''}`
            : (r.correction_reason ? 'Manual' : '-');
          return [idx + 1, r.roll_no || r.register_no, r.name, checkIn, verif, isPresent ? 'Present' : 'Absent'];
        }),
        filename: `Attendance_${sess.subject_code}_Sem${sess.semester}_${sess.section}_${sess.session_date}.pdf`,
      };
    }

    const summaryRows = dashboard.rows || [];
    const filterSub = subjects.find((s) => s.id === filters.subjectId);
    const totalStudents = summaryRows.length;
    const totalPresentSum = summaryRows.reduce((acc, r) => acc + Number(r.present || 0), 0);
    const totalAbsentSum = summaryRows.reduce((acc, r) => acc + Number(r.absent || 0), 0);
    const avgPct = totalStudents > 0
      ? Math.round(summaryRows.reduce((acc, r) => acc + Number(r.percentage || 0), 0) / totalStudents)
      : 0;

    return {
      title: 'Department Attendance Summary Report',
      subtitle: `Semester ${filters.semester || 'All'} • Batch ${filters.section || 'All'}${filterSub ? ` • ${filterSub.code}` : ''}`,
      meta: [
        { label: 'Department', value: 'Computer Science Engineering' },
        { label: 'Semester', value: filters.semester ? `Semester ${filters.semester}` : 'All Semesters' },
        { label: 'Batch / Section', value: filters.section ? `Batch ${filters.section}` : 'All Batches' },
        { label: 'Subject Filter', value: filterSub ? `${filterSub.code} — ${filterSub.name}` : 'All Subjects' },
        { label: 'Month Filter', value: filters.month || 'All Months' },
        { label: 'Overall Summary', value: `${totalStudents} Students • Avg ${avgPct}% (${totalPresentSum}P / ${totalAbsentSum}A)` },
        { label: 'Generated On', value: generatedAt },
      ],
      columns: ['S.No', 'Roll No', 'Student Name', 'Sem / Sec', 'Present', 'Absent', 'Attendance %', 'Status'],
      rows: summaryRows.map((r, idx) => [
        idx + 1,
        r.rollNo || r.registerNo,
        r.name,
        `Sem ${r.semester} (${r.section})`,
        r.present,
        r.absent,
        `${r.percentage}%`,
        r.status,
      ]),
      filename: `AU_CSE_Attendance_Summary_Sem${filters.semester || 'All'}_${filters.section || 'All'}.pdf`,
    };
  };

  const downloadAttendancePDF = (payloadInput = null) => {
    const report = payloadInput || buildAttendanceReportPayload();
    const doc = new jsPDF();

    doc.setFillColor(15, 23, 42);
    doc.rect(14, 12, 182, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('ANNAMALAI UNIVERSITY', 105, 21, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Department of Computer Science Engineering', 105, 28, { align: 'center' });
    doc.setTextColor(147, 197, 253);
    doc.text(report.title, 105, 34, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9.5);
    let y = 46;
    report.meta.forEach((item, idx) => {
      const colX = idx % 2 === 0 ? 16 : 110;
      if (idx % 2 === 0 && idx > 0) y += 6.5;
      doc.setFont('helvetica', 'bold');
      doc.text(`${item.label}:`, colX, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(item.value || '-').slice(0, 42), colX + 34, y);
    });

    autoTable(doc, {
      startY: y + 10,
      head: [report.columns],
      body: report.rows.length > 0 ? report.rows : [['-', 'No attendance records found for current selection', '', '', '']],
      headStyles: { fillColor: [30, 41, 59] },
      styles: { fontSize: 8.5 },
    });

    doc.save(report.filename);
    setNotice({ type: 'success', text: `Downloaded PDF: ${report.filename}` });
  };

  const openPdfPreview = (sessionOverride = null) => {
    setPdfPreview(buildAttendanceReportPayload(sessionOverride));
  };

  return (
    <div className="space-y-5">
      {/* Clean Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slateDark">Attendance Management</h1>
          <p className="text-xs text-gray-400 mt-0.5">Start class sessions, share live PIN / QR, and manage student attendance</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (mainView === 'create') {
                setSelectedSession(null);
                setSessionRecords([]);
                setMainView('sessions');
              } else {
                setMainView('create');
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
          >
            <Plus className="w-4 h-4" />
            {mainView === 'create' ? 'Back to Live Sessions' : 'Start New Session'}
          </button>
          <button
            type="button"
            onClick={() => openPdfPreview()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card hover:bg-brandSoft hover:text-brand transition"
          >
            <FileText className="w-4 h-4" /> Preview PDF
          </button>
          <button
            type="button"
            onClick={() => downloadAttendancePDF()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slateDark hover:bg-slateCard text-white text-xs font-bold shadow-card transition"
          >
            <Download className="w-4 h-4" /> Download PDF
          </button>
          <button
            type="button"
            onClick={() => downloadBackendExcel(`/attendance/export?semester=${filters.semester}&section=${filters.section}&subjectId=${filters.subjectId}`, 'AU_CSE_Attendance.xlsx')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card hover:bg-brandSoft hover:text-brand"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
        </div>
      </div>

      {/* Simple 3-Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setSelectedSession(null); setSessionRecords([]); setMainView('sessions'); }}
          className={`px-4 py-2 rounded-full text-xs font-bold transition ${
            mainView === 'sessions' ? 'bg-slateDark text-white shadow-card' : 'bg-white text-gray-500 border border-slate-200 hover:text-slateDark'
          }`}
        >
          Attendance Sessions Log ({sessions.length})
        </button>
        <button
          type="button"
          onClick={() => setMainView('create')}
          className={`px-4 py-2 rounded-full text-xs font-bold transition ${
            mainView === 'create' ? 'bg-slateDark text-white shadow-card' : 'bg-white text-gray-500 border border-slate-200 hover:text-slateDark'
          }`}
        >
          + New Session Setup
        </button>
        <button
          type="button"
          onClick={() => setMainView('reports')}
          className={`px-4 py-2 rounded-full text-xs font-bold transition ${
            mainView === 'reports' ? 'bg-slateDark text-white shadow-card' : 'bg-white text-gray-500 border border-slate-200 hover:text-slateDark'
          }`}
        >
          Summary &amp; History
        </button>
      </div>

      {notice && (
        <div className={`p-3.5 rounded-2xl text-xs font-bold border ${
          notice.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'
        }`}>
          {notice.text}
        </div>
      )}

      {/* VIEW 1: SIMPLE NEW SESSION FORM */}
      {mainView === 'create' && (
        <form onSubmit={handleStartSession} className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-5">
          <div>
            <h3 className="font-extrabold text-base text-slateDark">Start New Attendance Session</h3>
            <p className="text-xs text-gray-400 mt-0.5">Pick your class and classroom below to generate a live 4-digit PIN</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-bold text-slateDark mb-1.5">
                Select Subject <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name} (Sem {s.semester})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">
                Semester <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={sem}>Semester {sem}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">
                Section / Batch <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.section}
                onChange={(e) => setForm({ ...form, section: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              >
                <option value="A">Batch A (Section A)</option>
                <option value="B">Batch B (Section B)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">Period Number</label>
              <select
                value={form.periodNumber}
                onChange={(e) => setForm({ ...form, periodNumber: Number(e.target.value) })}
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                  <option key={p} value={p}>Period {p}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slateDark mb-1.5">Classroom / Lab Location</label>
              <input
                type="text"
                value={form.customRoomName}
                onChange={(e) => setForm({ ...form, customRoomName: e.target.value })}
                placeholder="Enter room number / location (e.g. Room 204, Phoenix '99 Hall)"
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slateDark mb-1.5">
                Active Duration <span className="text-rose-500">*</span>
              </label>
              <select
                value={form.pinExpiryMinutes}
                onChange={(e) => setForm({ ...form, pinExpiryMinutes: Number(e.target.value) })}
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
              >
                <option value={5}>5 Minutes (Quick)</option>
                <option value={10}>10 Minutes (Standard)</option>
                <option value={15}>15 Minutes (Extended)</option>
                <option value={30}>30 Minutes (Lab Session)</option>
                <option value={60}>1 Hour (60 Minutes)</option>
              </select>
            </div>
          </div>

          {/* Collapsible Advanced GPS & Session Options */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvancedGps((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-appBg border border-slate-200 text-xs font-bold text-slateDark hover:border-brand transition"
            >
              <MapPin className="w-3.5 h-3.5 text-brand" />
              GPS Geofence, Date &amp; QR Options
              {showAdvancedGps ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showAdvancedGps && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs items-end">
                <div>
                  <label className="block font-bold text-slateDark mb-1.5">Session Type</label>
                  <select
                    value={form.sessionType}
                    onChange={(e) => setForm({ ...form, sessionType: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark"
                  >
                    <option value="Lecture / Theory">Lecture / Theory</option>
                    <option value="Lab / Practical">Lab / Practical</option>
                    <option value="Tutorial / Seminar">Tutorial / Seminar</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slateDark mb-1.5">Session Date</label>
                  <input
                    type="date"
                    value={form.sessionDate}
                    onChange={(e) => setForm({ ...form, sessionDate: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark"
                  />
                </div>
                <div className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 text-xs font-semibold text-gray-500 flex items-center">
                  QR Code is always optional (students can scan QR or use PIN)
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </span>
                    <div>
                      <h4 className="font-extrabold text-sm text-slateDark">Location-Wise Attendance &amp; Distance Verification</h4>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Restrict student check-in within {form.geofenceRadius}m radius
                      </p>
                      <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, geofenceEnabled: !f.geofenceEnabled }))}
                        className="mt-2 inline-flex items-center gap-2 text-xs font-extrabold text-slateDark"
                      >
                        <span className={`w-9 h-5 rounded-full p-0.5 transition flex items-center ${form.geofenceEnabled ? 'bg-brand justify-end' : 'bg-slate-300 justify-start'}`}>
                          <span className="w-4 h-4 rounded-full bg-white shadow-sm" />
                        </span>
                        {form.geofenceEnabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  </div>
                  {form.geofenceEnabled && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-gray-500">Radius:</span>
                      {[5, 10, 20, 30].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, geofenceRadius: r }))}
                          className={`h-8 px-3 rounded-full font-extrabold border transition ${
                            Number(form.geofenceRadius) === r
                              ? 'bg-brand text-white border-brand shadow-sm'
                              : 'bg-white text-slateDark border-slate-200 hover:border-brand hover:text-brand'
                          }`}
                        >
                          {r}m
                        </button>
                      ))}
                      <select
                        value={form.geofenceRadius}
                        onChange={(e) => setForm({ ...form, geofenceRadius: Number(e.target.value) })}
                        className="h-9 px-3 rounded-full border border-slate-200 bg-appBg font-bold text-slateDark"
                      >
                        <option value={5}>5m</option>
                        <option value={10}>10m</option>
                        <option value={20}>20m</option>
                        <option value={30}>30m</option>
                        <option value={50}>50m</option>
                        <option value={80}>80m</option>
                        <option value={100}>100m</option>
                        <option value={120}>120m</option>
                        <option value={150}>150m</option>
                        <option value={250}>250m</option>
                      </select>
                    </div>
                  )}
                </div>

                {form.geofenceEnabled && (
                  <div className="p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={detectFacultyGps}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab transition"
                      >
                        <LocateFixed className="w-3.5 h-3.5" /> Detect My Live GPS Location
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPresets((p) => !p)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-appBg text-slateDark font-bold transition"
                      >
                        <Building2 className="w-3.5 h-3.5 text-gray-500" /> Campus Presets
                      </button>
                    </div>

                    {showPresets && (
                      <div className="flex flex-wrap gap-2">
                        {CAMPUS_LANDMARKS.map((lm) => (
                          <button
                            key={lm.label}
                            type="button"
                            onClick={() => {
                              setForm((f) => ({ ...f, customLat: lm.lat, customLng: lm.lng, geofenceRadius: lm.radius }));
                              setGpsStatus(`Selected preset: ${lm.label} (${lm.lat}, ${lm.lng})`);
                              setShowPresets(false);
                            }}
                            className="px-3 py-1 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white font-bold text-[11px] transition"
                          >
                            {lm.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slateDark mb-1">Latitude *</label>
                        <div className="flex items-center h-10 rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <span className="w-9 h-full flex items-center justify-center border-r border-slate-200 bg-appBg text-brand shrink-0">
                            <Compass className="w-4 h-4" />
                          </span>
                          <input
                            type="number"
                            step="any"
                            value={form.customLat}
                            onChange={(e) => setForm({ ...form, customLat: e.target.value })}
                            className="w-full h-full px-3 text-xs font-semibold text-slateDark focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-bold text-slateDark mb-1">Longitude *</label>
                        <div className="flex items-center h-10 rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <span className="w-9 h-full flex items-center justify-center border-r border-slate-200 bg-appBg text-brand shrink-0">
                            <Compass className="w-4 h-4" />
                          </span>
                          <input
                            type="number"
                            step="any"
                            value={form.customLng}
                            onChange={(e) => setForm({ ...form, customLng: e.target.value })}
                            className="w-full h-full px-3 text-xs font-semibold text-slateDark focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-brandSoft/60 border border-brand/20 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-brand font-semibold">
                        <Info className="w-4 h-4 shrink-0" />
                        {gpsStatus || 'Click "Detect My Live GPS Location" to pinpoint faculty coordinates.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setForm((f) => ({ ...f, customLat: '11.391700', customLng: '79.713600', geofenceRadius: 120 }));
                          setGpsStatus('Applied Default: Campus Coordinate.');
                        }}
                        className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slateDark font-bold hover:border-brand hover:text-brand"
                      >
                        Default: Campus Coordinate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMainView('sessions')}
              className="px-5 py-2.5 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark hover:bg-appBg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={starting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition disabled:opacity-60"
            >
              <Play className="w-4 h-4" /> {starting ? 'Starting...' : 'Start Session & Generate PIN'}
            </button>
          </div>
        </form>
      )}

      {/* VIEW 2: ATTENDANCE SESSIONS LOG -> DETAIL VIEW */}
      {mainView === 'sessions' && !selectedSession && (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slateDark">Attendance Sessions Log</h2>
              <p className="text-xs text-gray-400 mt-0.5">Manage live attendance sessions and review historical turnout</p>
            </div>
            <button
              type="button"
              onClick={() => setMainView('create')}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-fab self-start transition"
            >
              <Plus className="w-4 h-4" /> New Session
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="py-10 text-center bg-appBg rounded-2xl space-y-3">
              <p className="text-xs text-gray-400 font-medium">No attendance sessions found yet.</p>
              <button
                type="button"
                onClick={() => setMainView('create')}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-brand text-white text-xs font-bold shadow-fab"
              >
                <Plus className="w-4 h-4" /> Start New Session
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-appBg text-slateDark font-extrabold">
                  <tr>
                    <th className="px-4 py-3 text-left rounded-l-xl">S.No</th>
                    <th className="px-4 py-3 text-left">Subject</th>
                    <th className="px-4 py-3 text-left">Date &amp; Time</th>
                    <th className="px-4 py-3 text-left">Sem / Sec</th>
                    <th className="px-4 py-3 text-left">Session PIN</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Turnout</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-right rounded-r-xl">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessions.map((s, idx) => (
                    <tr
                      key={s.id}
                      onClick={() => inspectSession(s)}
                      className="hover:bg-appBg/60 cursor-pointer transition"
                    >
                      <td className="px-4 py-3.5 font-extrabold text-gray-500">{idx + 1}</td>
                      <td className="px-4 py-3.5">
                        <p className="text-[11px] font-extrabold text-brand uppercase">{s.subject_code}</p>
                        <p className="font-bold text-slateDark text-xs mt-0.5">{s.subject_name}</p>
                      </td>
                      <td className="px-4 py-3.5 text-gray-500 font-medium whitespace-nowrap">
                        {formatSessionDateTime(s)}
                      </td>
                      <td className="px-4 py-3.5 text-slateDark font-semibold whitespace-nowrap">
                        Sem {s.semester} (Batch {s.section})
                      </td>
                      <td className="px-4 py-3.5 font-extrabold tracking-wider text-slateDark">
                        {s.pin_code}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-extrabold">
                            QR
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-extrabold">
                            <MapPin className="w-3 h-3" /> {Number(s.geofence_radius) >= 50000 ? 'No Geofence' : `≤ ${s.geofence_radius}m`}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-extrabold text-emerald-600 whitespace-nowrap">
                        {s.present_count ?? 0} Students
                      </td>
                      <td className="px-4 py-3.5">
                        {s.status === 'active' ? (
                          <div className="inline-flex flex-col gap-1">
                            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-600 w-fit">
                              Active
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-brand tabular-nums">
                              <Clock className="w-3 h-3" /> {getRemainingInfo(s).label}
                            </span>
                          </div>
                        ) : (
                          <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-slate-200/80 text-slate-600">
                            Closed
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => inspectSession(s)}
                            title="View live session & roster"
                            aria-label={`View session ${s.subject_code}`}
                            className="p-1.5 rounded-lg text-sky-500 hover:bg-sky-50 hover:text-sky-600 transition"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {s.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => handleCloseSession(s.id)}
                              title="End session"
                              aria-label={`End session ${s.subject_code}`}
                              className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 hover:text-amber-600 transition"
                            >
                              <StopCircle className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingId === s.id}
                            onClick={() => handleDeleteSession(s)}
                            title="Delete session"
                            aria-label={`Delete session ${s.subject_code}`}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-600 transition disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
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
      )}

      {mainView === 'sessions' && selectedSession && (
        <div className="space-y-5">
          {/* Selected Session Detail Header matching Screenshot 2 */}
          <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <span className="text-xs font-extrabold text-brand uppercase">{selectedSession.subject_code}</span>
              <h2 className="text-2xl font-extrabold text-slateDark mt-0.5 break-words">{selectedSession.subject_name}</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Semester {selectedSession.semester} (Sec Batch {selectedSession.section}) &bull; {selectedSession.classroom_name || selectedSession.room_code}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {selectedSession.status === 'active' && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold tabular-nums border ${
                    selectedCountdown.expired
                      ? 'bg-rose-50 text-rose-600 border-rose-200'
                      : selectedCountdown.urgent
                      ? 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse'
                      : 'bg-brandSoft text-brand border-brand/20'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {selectedCountdown.expired ? 'Time Expired (00:00)' : `Ends in ${selectedCountdown.label}`}
                </span>
              )}
              {selectedSession.status === 'active' && (
                <button
                  type="button"
                  onClick={() => handleCloseSession(selectedSession.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold shadow-sm transition"
                >
                  <StopCircle className="w-4 h-4" /> End Session Now
                </button>
              )}
              <button
                type="button"
                onClick={() => openPdfPreview(selectedSession)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-brandSoft text-slateDark hover:text-brand text-xs font-bold transition"
              >
                <FileText className="w-3.5 h-3.5" /> Preview PDF
              </button>
              <button
                type="button"
                onClick={() => downloadAttendancePDF(buildAttendanceReportPayload(selectedSession))}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-sm transition"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
              <button
                type="button"
                disabled={deletingId === selectedSession.id}
                onClick={() => handleDeleteSession(selectedSession)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold transition disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> {deletingId === selectedSession.id ? 'Deleting...' : 'Delete'}
              </button>
              <button
                type="button"
                onClick={() => { setSelectedSession(null); setSessionRecords([]); }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white hover:bg-appBg text-slateDark text-xs font-bold transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sessions
              </button>
            </div>
          </div>

          {/* 2-Column Live PIN/QR + Real-time Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 hero-gradient text-white rounded-2xl p-6 shadow-phone flex flex-col items-center justify-center text-center space-y-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-widest uppercase text-emerald-400">
                <KeyRound className="w-3.5 h-3.5" />
                {selectedSession.status === 'active' ? 'LIVE ATTENDANCE PIN' : 'SESSION PIN (CLOSED)'}
              </span>
              <div className="text-4xl sm:text-5xl font-extrabold tracking-[0.18em] text-white">
                {selectedSession.pin_code}
              </div>
              <p className="text-xs text-slate-300 max-w-[260px]">
                Display this 4-Digit PIN to students or show QR Code
              </p>
              {selectedSession.qrDataUrl ? (
                <div className="bg-white p-2.5 rounded-2xl shadow-lg mt-1">
                  <img src={selectedSession.qrDataUrl} alt="Attendance QR" loading="lazy" decoding="async" className="w-32 h-32 object-contain" />
                </div>
              ) : (
                <div className="px-4 py-2 rounded-xl bg-white/10 text-[11px] font-semibold text-indigo-100">
                  QR Token: {selectedSession.qr_token}
                </div>
              )}
              {selectedSession.status === 'active' && (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 text-xs font-extrabold tabular-nums text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  {selectedCountdown.expired ? 'PIN Expired' : `Time Left: ${selectedCountdown.label}`}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-100 p-5 sm:p-6 shadow-card flex flex-col justify-between space-y-5">
              <div className="flex items-center gap-2">
                <PieChart className="w-4 h-4 text-brand" />
                <h4 className="font-extrabold text-sm text-slateDark">Attendance Real-time Stats</h4>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3.5 rounded-2xl bg-appBg border border-slate-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">TOTAL ENROLLED</p>
                  <p className="text-2xl font-extrabold text-slateDark mt-1">{totalEnrolled}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">PRESENT NOW</p>
                  <p className="text-2xl font-extrabold text-emerald-600 mt-1">{presentNow}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-50/50 border border-rose-100">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500">ABSENT</p>
                  <p className="text-2xl font-extrabold text-rose-600 mt-1">{absentNow}</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-gray-400">Turnout Percentage</span>
                  <span className="text-slateDark">{turnoutPct}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-brand transition-all duration-300" style={{ width: `${turnoutPct}%` }} />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="font-bold text-slateDark">Geofence Verification:</span>
                  <span className="text-gray-500">
                    {selectedSession.geofence_radius >= 10000 ? 'Relaxed' : 'Active'} &bull; Distance limit:
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold">
                    {selectedSession.geofence_radius}m Radius
                  </span>
                </div>
                <a
                  href={`https://www.google.com/maps?q=${selectedSession.latitude},${selectedSession.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-brand font-bold hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View Geofence Location
                </a>
              </div>
            </div>
          </div>

          {/* Student Roster & Live Status */}
          <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-brand" />
                <h4 className="font-extrabold text-sm text-slateDark">Student Roster &amp; Live Status</h4>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-600 text-[11px] font-bold">
                  <Shield className="w-3 h-3" /> Geofence &le; {selectedSession.geofence_radius}m
                </span>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold ${
                  selectedSession.status === 'active'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    : 'bg-appBg border-slate-200 text-gray-500'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${selectedSession.status === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
                  {selectedSession.status === 'active' ? 'Auto-refresh active' : 'Session closed'}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-appBg text-slateDark uppercase font-extrabold">
                  <tr>
                    <th className="px-3 py-2.5 text-left">S.No</th>
                    <th className="px-3 py-2.5 text-left">Roll No</th>
                    <th className="px-3 py-2.5 text-left">Student Name</th>
                    <th className="px-3 py-2.5 text-center">Check-in Time</th>
                    <th className="px-3 py-2.5 text-center">Verification &amp; Distance</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Manual Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessionRecords.map((r, idx) => {
                    const isPresent = r.status === 'Present';
                    const checkIn = r.marked_at
                      ? new Date(r.marked_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                      : '-';
                    const verificationSummary = r.location_verified || r.pin_verified || r.qr_verified
                      ? `${r.location_verified ? `GPS ${Math.round(r.distance_meters ?? 0)}m` : '-'} • ${r.pin_verified ? 'PIN' : '-'}${r.qr_verified ? ' • QR' : ''}`
                      : (r.correction_reason ? 'Manual' : '-');

                    return (
                      <tr key={r.student_id} className="hover:bg-appBg/60 transition">
                        <td className="px-3 py-3 font-bold text-gray-500">{idx + 1}</td>
                        <td className="px-3 py-3 font-extrabold text-slateDark">{r.roll_no || r.register_no}</td>
                        <td className="px-3 py-3 font-semibold text-gray-600">{r.name}</td>
                        <td className="px-3 py-3 text-center text-gray-400 font-medium">{checkIn}</td>
                        <td className="px-3 py-3 text-center text-gray-400 font-medium">{verificationSummary}</td>
                        <td className="px-3 py-3 text-center">
                          <span className={`font-extrabold ${isPresent ? 'text-emerald-600' : 'text-rose-500'}`}>
                            {isPresent ? 'Present' : 'Absent'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleCorrect(r.student_id, isPresent ? 'Not Present' : 'Present')}
                            className={`font-extrabold hover:underline ${isPresent ? 'text-rose-500' : 'text-brand'}`}
                          >
                            {isPresent ? 'Mark Absent' : 'Mark Present'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: SUMMARY & CORRECTION HISTORY */}
      {mainView === 'reports' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setReportTab('dashboard')}
              className={`px-4 py-2 rounded-full text-xs font-bold ${
                reportTab === 'dashboard' ? 'bg-brand text-white shadow-fab' : 'bg-white text-gray-500 shadow-card'
              }`}
            >
              Attendance Summary Dashboard
            </button>
            <button
              type="button"
              onClick={() => setReportTab('corrections')}
              className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                reportTab === 'corrections' ? 'bg-brand text-white shadow-fab' : 'bg-white text-gray-500 shadow-card'
              }`}
            >
              <History className="w-3.5 h-3.5" /> Correction History ({corrections.length})
            </button>
          </div>

          {reportTab === 'dashboard' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <select value={filters.semester} onChange={(e) => setFilters({ ...filters, semester: e.target.value })} className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold shadow-card">
                  <option value="">All Semesters</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
                </select>
                <select value={filters.section} onChange={(e) => setFilters({ ...filters, section: e.target.value })} className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold shadow-card">
                  <option value="">All Sections</option>
                  {['A', 'B'].map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
                </select>
                <select value={filters.subjectId} onChange={(e) => setFilters({ ...filters, subjectId: e.target.value })} className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold shadow-card">
                  <option value="">All Subjects</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                </select>
                <input type="month" value={filters.month} onChange={(e) => setFilters({ ...filters, month: e.target.value })} className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold shadow-card" />
              </div>

              <DataTable
                searchPlaceholder="Search Roll No or Name..."
                data={dashboard.rows || []}
                columns={[
                  { header: 'S.No', accessor: 'studentId', render: (_r, idx) => <span className="font-bold text-gray-500">{idx + 1}</span> },
                  { header: 'Roll No', accessor: 'rollNo', render: (r) => <span className="font-extrabold text-brand">{r.rollNo || r.registerNo}</span> },
                  { header: 'Student Name', accessor: 'name', render: (r) => <span className="font-bold text-slateDark">{r.name}</span> },
                  { header: 'Present', accessor: 'present' },
                  { header: 'Absent', accessor: 'absent' },
                  { header: 'Percentage', accessor: 'percentage', render: (r) => <strong className="text-slateDark">{r.percentage}%</strong> },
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
                ]}
              />
            </div>
          ) : (
            <DataTable
              searchPlaceholder="Search correction logs..."
              data={corrections}
              columns={[
                { header: 'S.No', accessor: 'id', render: (_r, idx) => <span className="font-bold text-gray-500">{idx + 1}</span> },
                { header: 'Roll No & Student', accessor: 'roll_no', render: (r) => `${r.roll_no || r.register_no} (${r.student_name})` },
                { header: 'Subject / Date', accessor: 'subject_code', render: (r) => `${r.subject_code} • ${r.session_date} P${r.period_number}` },
                { header: 'Updated Status', accessor: 'status' },
                { header: 'Reason', accessor: 'correction_reason' },
                { header: 'Corrected By', accessor: 'corrected_by_name' },
              ]}
            />
          )}
        </div>
      )}

      {/* Attendance PDF Preview & Download Modal */}
      {pdfPreview && (
        <div className="fixed inset-0 z-50 bg-slateDark/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-3xl shadow-2xl border border-slate-100 flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 bg-appBg border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-sm text-slateDark">Attendance PDF Preview</h3>
                  <p className="text-[11px] text-gray-400">{pdfPreview.filename}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 bg-white text-slateDark text-xs font-bold hover:bg-brandSoft hover:text-brand transition"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => downloadAttendancePDF(pdfPreview)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
                >
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPdfPreview(null)}
                  className="w-9 h-9 rounded-full bg-white border border-slate-200 text-gray-500 hover:text-slateDark flex items-center justify-center"
                  aria-label="Close PDF preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-7 space-y-5">
              <div className="hero-gradient text-white rounded-2xl p-5 text-center shadow-md">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-wide">ANNAMALAI UNIVERSITY</h2>
                <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">Department of Computer Science Engineering</p>
                <p className="text-xs font-bold uppercase tracking-widest text-sky-300 mt-2">{pdfPreview.title}</p>
                <p className="text-[11px] text-indigo-100/80 mt-0.5">{pdfPreview.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-appBg p-4 rounded-2xl border border-slate-100 text-xs">
                {pdfPreview.meta.map((m) => (
                  <div key={m.label}>
                    <p className="text-[10px] font-bold uppercase text-gray-400">{m.label}</p>
                    <p className="font-bold text-slateDark mt-0.5">{m.value}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto border border-slate-100 rounded-2xl">
                <table className="w-full text-xs">
                  <thead className="hero-gradient text-white text-[11px] uppercase tracking-wider">
                    <tr>
                      {pdfPreview.columns.map((col) => (
                        <th key={col} className="px-4 py-3 text-left">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pdfPreview.rows.length === 0 ? (
                      <tr>
                        <td colSpan={pdfPreview.columns.length} className="px-4 py-8 text-center text-gray-400">
                          No attendance records available for preview.
                        </td>
                      </tr>
                    ) : (
                      pdfPreview.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-brandSoft/30">
                          {row.map((cell, cIdx) => {
                            const isStatusCol = cIdx === row.length - 1;
                            return (
                              <td key={cIdx} className="px-4 py-2.5 font-semibold text-slateDark">
                                {isStatusCol ? (
                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                    cell === 'Present' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'
                                  }`}>
                                    {cell}
                                  </span>
                                ) : (
                                  cell
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
