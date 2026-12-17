import React, { useState } from 'react';
import { KeyRound, X, CheckCircle2 } from 'lucide-react';
import { changeUserPassword } from '../services/authService';
import { useAuth } from '../context/AuthContext';

export default function ChangePasswordModal({ onClose }) {
  const { user, refreshProfile } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      return setError('New password must be at least 6 characters.');
    }
    if (newPassword !== confirmPassword) {
      return setError('Passwords do not match.');
    }
    setSaving(true);
    try {
      await changeUserPassword({ currentPassword, newPassword });
      setSuccess('Password updated successfully!');
      await refreshProfile();
      setTimeout(() => onClose(), 900);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slateDark/45 backdrop-blur-[2px] p-4">
      <div className="bg-white rounded-[28px] max-w-md w-full p-6 shadow-2xl space-y-4 screen-fade">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <h3 className="font-extrabold text-slateDark text-sm">
              {user?.mustChangePassword ? 'First-Login Password Update' : 'Change Password'}
            </h3>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-appBg text-gray-500 flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        {user?.mustChangePassword && (
          <p className="text-xs bg-amber-50 border border-amber-200 text-amber-700 p-3 rounded-2xl font-medium">
            For account security, students should replace their default Date of Birth password after their first login.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">
              Current Password {user?.role === 'student' ? '(or DOB)' : ''}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs text-slateDark focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">New Password</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs text-slateDark focus:outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs text-slateDark focus:outline-none focus:border-brand"
            />
          </div>

          {error && <p className="text-xs text-rose-500 font-bold">{error}</p>}
          {success && (
            <p className="text-xs text-emerald-500 font-bold flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> {success}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-full text-xs font-bold text-gray-500 hover:bg-appBg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
