import React, { useState } from 'react';
import { KeyRound, Sun, Moon, ChevronRight, Clock, ShieldCheck, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import ChangePasswordModal from '../../components/ChangePasswordModal';

export default function StudentProfile() {
  const { user, logout, canLogout, darkMode, toggleDarkMode, remainingSeconds, settings } = useAuth();
  const profile = user?.profile || {};
  const [pwdOpen, setPwdOpen] = useState(false);
  const configuredLockSec = Number(settings?.student_logout_lock_seconds ?? 6);
  const lockDurationLabel =
    configuredLockSec === 0
      ? 'immediately'
      : configuredLockSec < 60
      ? `${configuredLockSec} second${configuredLockSec === 1 ? '' : 's'} after login`
      : `${Math.floor(configuredLockSec / 60)}m ${configuredLockSec % 60 ? `${configuredLockSec % 60}s ` : ''}after login`;

  const initials = (profile.name || user?.fullName || 'AU')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Refined Professional Academic Profile Header Card */}
      <div className="relative overflow-hidden hero-gradient text-white rounded-[28px] p-6 sm:p-7 shadow-card space-y-5">
        <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/15 backdrop-blur-md ring-4 ring-white/20 flex items-center justify-center text-lg sm:text-xl font-extrabold text-white shadow shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold uppercase tracking-wider text-indigo-100 mb-1">
                {profile.department_code || 'CSE'} • Student Profile
              </span>
              <h1 className="text-lg sm:text-xl font-extrabold text-white truncate">{profile.name || user?.fullName}</h1>
              <p className="text-xs text-indigo-100/85 mt-0.5 break-all">{profile.email || user?.email}</p>
            </div>
          </div>

          <button
            onClick={() => setPwdOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full glass-panel hover:bg-white/20 text-white text-xs font-bold self-start sm:self-auto transition shrink-0"
          >
            <KeyRound className="w-4 h-4" />
            Change Password
          </button>
        </div>

        {/* 3-Column Frosted Glass Stat Bar */}
        <div className="relative z-10 grid grid-cols-3 glass-panel rounded-2xl py-3 px-1 text-center">
          <div className="border-r border-white/15 px-1 min-w-0">
            <span className="text-xs sm:text-base font-extrabold text-white block truncate">{profile.register_no}</span>
            <span className="text-[10px] sm:text-[11px] text-indigo-100/80">Register No</span>
          </div>
          <div className="border-r border-white/15 px-1 min-w-0">
            <span className="text-xs sm:text-base font-extrabold text-white block truncate">Sem {profile.semester}</span>
            <span className="text-[10px] sm:text-[11px] text-indigo-100/80">Section {profile.section}</span>
          </div>
          <div className="px-1 min-w-0">
            <span className={`text-xs sm:text-base font-extrabold block truncate ${canLogout ? 'text-emerald-300' : 'text-amber-300'}`}>
              {canLogout ? 'Active' : `${remainingSeconds}s`}
            </span>
            <span className="text-[10px] sm:text-[11px] text-indigo-100/80">
              {canLogout ? 'Logout Ready' : 'Logout Lock'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <button
            onClick={toggleDarkMode}
            className="w-full bg-white rounded-2xl p-4 shadow-card flex items-center justify-between hover:bg-brandSoft/40 transition"
          >
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-sky-50 text-sky-500 flex items-center justify-center">
                {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
              </span>
              <div className="text-left">
                <p className="text-sm font-extrabold text-slateDark">Appearance</p>
                <p className="text-xs text-gray-400">Toggle Light / Dark portal theme</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-brandSoft text-brand text-xs font-bold">
                {darkMode ? 'Dark' : 'Light'}
              </span>
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </div>
          </button>

          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-card space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-extrabold text-sm text-slateDark">Session & Manual Logout</h3>
                <p className="text-xs text-gray-400">
                  Page stays logged in — manual Logout becomes available {lockDurationLabel}.
                </p>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-appBg border border-slate-100 flex items-center justify-between text-xs">
              <span className="font-bold text-slateDark flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-500" /> Authenticated Portal Session
              </span>
              <span className={`px-3 py-1 rounded-full font-extrabold ${
                canLogout ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
              }`}>
                {canLogout ? 'Logout Unlocked' : `Unlocks in ${remainingSeconds}s`}
              </span>
            </div>
            <button
              onClick={logout}
              disabled={!canLogout}
              className={`w-full py-3 rounded-full text-xs font-bold flex items-center justify-center gap-2 transition ${
                canLogout
                  ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-card cursor-pointer'
                  : 'bg-slate-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              <LogOut className="w-4 h-4" />
              {canLogout ? 'Log Out Manually' : `Log Out (Wait ${remainingSeconds}s)`}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-card space-y-4">
          <h3 className="font-extrabold text-sm text-slateDark">Student Academic Details</h3>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div><p className="text-gray-400 font-semibold">Full Name</p><p className="font-bold text-slateDark mt-0.5">{profile.name}</p></div>
            <div><p className="text-gray-400 font-semibold">Register Number</p><p className="font-bold text-slateDark mt-0.5">{profile.register_no}</p></div>
            <div><p className="text-gray-400 font-semibold">Roll Number</p><p className="font-bold text-slateDark mt-0.5">{profile.roll_no}</p></div>
            <div><p className="text-gray-400 font-semibold">Department</p><p className="font-bold text-slateDark mt-0.5">{profile.department_code}</p></div>
            <div><p className="text-gray-400 font-semibold">Semester / Section</p><p className="font-bold text-slateDark mt-0.5">Sem {profile.semester} — Sec {profile.section}</p></div>
            <div><p className="text-gray-400 font-semibold">Date of Birth</p><p className="font-bold text-slateDark mt-0.5">{profile.dob}</p></div>
            <div><p className="text-gray-400 font-semibold">Email</p><p className="font-bold text-slateDark mt-0.5 truncate">{profile.email}</p></div>
            <div><p className="text-gray-400 font-semibold">Academic Year</p><p className="font-bold text-slateDark mt-0.5">{profile.academic_year}</p></div>
          </div>
        </div>
      </div>

      {pwdOpen && <ChangePasswordModal onClose={() => setPwdOpen(false)} />}
    </div>
  );
}
