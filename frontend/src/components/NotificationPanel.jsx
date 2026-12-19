import React, { useState, useEffect } from 'react';
import { Bell, Check, Megaphone, Trash2, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function NotificationPanel({ onClose }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [showPublish, setShowPublish] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({ title: '', message: '', category: 'Announcement', targetRole: 'all', targetSemester: '' });

  const loadNotifications = async () => {
    try {
      const { data } = await api.get('/department/notifications');
      setNotifications(data.notifications || []);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not load notifications.');
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const notifySync = () => {
    window.dispatchEvent(new Event('notifications-updated'));
  };

  const markRead = async (id) => {
    try {
      await api.post(`/department/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      notifySync();
    } catch {
      setErrorMsg('Failed to mark notification as read.');
    }
  };

  const markAllRead = async () => {
    try {
      await api.post('/department/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      notifySync();
    } catch {
      setErrorMsg('Failed to mark all notifications as read.');
    }
  };

  const dismissOne = async (id) => {
    try {
      await api.delete(`/department/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      notifySync();
    } catch {
      setErrorMsg('Failed to dismiss notification.');
    }
  };

  const clearAll = async () => {
    if (!notifications.length || clearing) return;
    setClearing(true);
    try {
      await api.delete('/department/notifications/clear');
      setNotifications([]);
      notifySync();
    } catch {
      setErrorMsg('Failed to clear notifications.');
    } finally {
      setClearing(false);
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    try {
      await api.post('/department/notifications', form);
      setForm({ title: '', message: '', category: 'Announcement', targetRole: 'all', targetSemester: '' });
      setShowPublish(false);
      await loadNotifications();
      notifySync();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to publish announcement.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slateDark/45 backdrop-blur-[2px]">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <h3 className="font-extrabold text-sm text-slateDark">Notifications & Announcements</h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {notifications.some((n) => !n.is_read) && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white text-[11px] font-bold transition"
                title="Mark all as read"
              >
                <Check className="w-3.5 h-3.5" />
                Read All
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                disabled={clearing}
                onClick={clearAll}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white text-xs font-bold transition disabled:opacity-60"
                title="Clear all notifications"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {clearing ? 'Clearing...' : 'Clear All'}
              </button>
            )}
            {user?.role !== 'student' && (
              <button
                onClick={() => setShowPublish(!showPublish)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand text-white text-xs font-bold shadow-fab"
              >
                <Megaphone className="w-3.5 h-3.5" />
                Publish
              </button>
            )}
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-appBg text-gray-500 flex items-center justify-center hover:text-slateDark">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showPublish && (
          <form onSubmit={handlePublish} className="p-4 bg-brandSoft/60 border-b border-indigo-100 space-y-2.5">
            <input
              required
              placeholder="Announcement title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            />
            <textarea
              required
              rows={2}
              placeholder="Message details..."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option>Announcement</option>
                <option>Exam</option>
                <option>Attendance</option>
                <option>Assignment</option>
                <option>Timetable</option>
                <option>Holiday</option>
                <option>Event</option>
              </select>
              <select
                value={form.targetRole}
                onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">All Users</option>
                <option value="student">Students Only</option>
                <option value="staff">Staff Only</option>
              </select>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-full bg-brand text-white text-xs font-bold shadow-fab">
              Send Notification
            </button>
          </form>
        )}

        {errorMsg && (
          <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <p className="p-8 text-center text-xs text-gray-400">No notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className={`p-4 ${n.is_read ? 'bg-white' : 'bg-brandSoft/40'}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-brandSoft text-brand">
                    {n.category}
                  </span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        className="text-[11px] font-bold text-brand hover:underline flex items-center gap-0.5"
                      >
                        <Check className="w-3 h-3" /> Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dismissOne(n.id)}
                      className="text-[11px] font-bold text-rose-500 hover:underline flex items-center gap-0.5"
                      title="Clear notification"
                    >
                      <X className="w-3 h-3" /> Clear
                    </button>
                  </div>
                </div>
                <h4 className="font-bold text-sm text-slateDark mt-1.5">{n.title}</h4>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">{n.message}</p>
                <p className="text-[10px] text-gray-400 mt-2 font-medium">
                  {n.author_name || 'Department Admin'} • {new Date(n.created_at).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
