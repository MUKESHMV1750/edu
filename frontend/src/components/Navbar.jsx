import React, { useState, useEffect } from 'react';
import { Bell, LogOut, Menu, ShieldAlert, Radio, KeyRound, Sun, Moon, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

function formatCountdown(totalSec) {
  if (totalSec === null || totalSec === undefined) return '';
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function Navbar({ onToggleSidebar, onOpenNotifications, onOpenPasswordModal, onReopenLiveClass }) {
  const { user, logout, canLogout, minimizedLiveClass, darkMode, toggleDarkMode, remainingSeconds, settings } = useAuth();
  const configuredLockSeconds = Number(settings?.student_logout_lock_seconds ?? 6);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }
    let mounted = true;
    let lastFetchedAt = 0;
    let inFlight = false;
    const fetchUnreadCount = (force = false) => {
      if (inFlight || (!force && document.hidden)) return;
      const now = Date.now();
      if (!force && now - lastFetchedAt < 2000) return;
      inFlight = true;
      api.get('/department/notifications')
        .then(({ data }) => {
          lastFetchedAt = Date.now();
          if (mounted) {
            const count = typeof data.unreadCount === 'number'
              ? data.unreadCount
              : (data.notifications || []).filter((n) => !n.is_read).length;
            setUnreadCount(count);
          }
        })
        .catch(() => {})
        .finally(() => {
          inFlight = false;
        });
    };
    const handleForcedUpdate = () => fetchUnreadCount(true);
    const handleVisibility = () => {
      if (!document.hidden) fetchUnreadCount(false);
    };
    fetchUnreadCount(true);
    const timer = setInterval(() => fetchUnreadCount(false), 30000);
    window.addEventListener('notifications-updated', handleForcedUpdate);
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      mounted = false;
      clearInterval(timer);
      window.removeEventListener('notifications-updated', handleForcedUpdate);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.id, user?.role]);

  const initials = (user?.fullName || 'AU')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 w-full bg-white/85 backdrop-blur-md border-b border-slate-200/70 px-3 sm:px-4 lg:px-6 h-16 flex items-center justify-between gap-2 no-print">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0"
          aria-label="Toggle Menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-brandSoft flex items-center justify-center shadow-card lg:hidden shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="7.5" height="7.5" rx="2.2" fill="#4F5FEF" />
              <circle cx="17.2" cy="6.8" r="3.8" fill="#7D8BFF" />
              <circle cx="6.8" cy="17.2" r="3.8" fill="#7D8BFF" />
              <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2" fill="#4F5FEF" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 rounded-full bg-brandSoft text-brand truncate">
                Annamalai University
              </span>
              <span className="hidden sm:inline text-xs font-bold text-slateDark truncate">
                Dept. of CSE — SEDMS
              </span>
            </div>
            <p className="text-[11px] text-gray-400 hidden md:block truncate">
              Student Engineering Department Management System
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {minimizedLiveClass && (
          <button
            onClick={onReopenLiveClass}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500 text-white text-xs font-bold shadow-fab animate-pulse"
          >
            <Radio className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resume PPT:</span> {minimizedLiveClass.session_code}
          </button>
        )}

        {user?.role === 'student' && remainingSeconds > 0 && (
          <div
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brandSoft text-brand text-[11px] font-extrabold"
            title={`Manual logout unlocks after ${configuredLockSeconds} seconds`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Logout in {remainingSeconds >= 60 ? formatCountdown(remainingSeconds) : `${remainingSeconds}s`}</span>
          </div>
        )}

        {user?.mustChangePassword && (
          <button
            onClick={onOpenPasswordModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-600 text-xs font-bold hover:bg-amber-100"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Update Default Password</span>
          </button>
        )}

        <button
          onClick={toggleDarkMode}
          className="w-9 h-9 rounded-full bg-white shadow-card border border-slate-100 flex items-center justify-center text-slateDark hover:text-brand transition-colors"
          title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          onClick={onOpenNotifications}
          className="relative w-9 h-9 rounded-full bg-white shadow-card border border-slate-100 flex items-center justify-center text-slateDark hover:text-brand transition-colors"
          title="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 ring-2 ring-white text-white text-[10px] leading-none font-extrabold flex items-center justify-center tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={onOpenPasswordModal}
          className="hidden sm:flex w-9 h-9 rounded-full bg-white shadow-card border border-slate-100 items-center justify-center text-slateDark hover:text-brand transition-colors"
          title="Change Password"
        >
          <KeyRound className="w-4 h-4" />
        </button>

        <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-slate-200/70">
          <div className="w-9 h-9 rounded-full bg-brand text-white text-xs font-extrabold flex items-center justify-center shadow-card">
            {initials}
          </div>
          <div className="flex flex-col text-left">
            <span className="text-xs font-extrabold text-slateDark leading-tight">{user?.fullName}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-brand">
              {user?.role}
              {user?.profile?.register_no ? ` • ${user.profile.register_no}` : user?.profile?.staff_id ? ` • ${user.profile.staff_id}` : ''}
            </span>
          </div>
        </div>

        <button
          onClick={logout}
          disabled={!canLogout}
          title={!canLogout ? `Manual logout unlocks in ${remainingSeconds}s` : 'Logout'}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition shadow-card ${
            canLogout
              ? 'bg-slateDark hover:bg-brandDark text-white cursor-pointer'
              : 'bg-slate-200 text-gray-400 cursor-not-allowed opacity-75'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {canLogout ? 'Logout' : `Logout (${remainingSeconds}s)`}
          </span>
        </button>
      </div>
    </header>
  );
}
