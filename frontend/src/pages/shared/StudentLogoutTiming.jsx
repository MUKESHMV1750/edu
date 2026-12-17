import React, { useEffect, useState } from 'react';
import { Clock, Save, ShieldCheck, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../services/api';

const PRESETS = [
  { label: 'Instant (0s)', seconds: 0 },
  { label: '6 Seconds', seconds: 6 },
  { label: '30 Seconds', seconds: 30 },
  { label: '1 Minute (60s)', seconds: 60 },
  { label: '5 Minutes (300s)', seconds: 300 },
  { label: '15 Minutes (900s)', seconds: 900 },
  { label: '30 Minutes (1800s)', seconds: 1800 },
];

function formatDurationLabel(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s === 0) return '0 seconds (instant unlock)';
  if (s < 60) return `${s} second${s === 1 ? '' : 's'}`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${mins}m ${rem}s (${s} seconds)` : `${mins} minute${mins === 1 ? '' : 's'} (${s} seconds)`;
}

export default function StudentLogoutTiming() {
  const [seconds, setSeconds] = useState('6');
  const [savedSeconds, setSavedSeconds] = useState(6);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    api.get('/department/student-logout-timing')
      .then((r) => {
        const val = r.data?.seconds ?? 6;
        setSeconds(String(val));
        setSavedSeconds(Number(val));
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setNotice(null);
    const num = Number(seconds);
    if (!Number.isFinite(num) || num < 0 || num > 86400) {
      return setNotice({ type: 'error', text: 'Please enter a valid number between 0 and 86400 seconds.' });
    }
    setSaving(true);
    try {
      const { data } = await api.put('/department/student-logout-timing', { seconds: Math.round(num) });
      setSavedSeconds(data.seconds);
      setSeconds(String(data.seconds));
      setNotice({ type: 'success', text: data.message });
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to update student logout timing.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Student Logout Timing</h1>
        <p className="text-xs text-gray-400 mt-0.5">
          Configure how long after login the Student manual Logout button unlocks (page stays logged in)
        </p>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold border flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-600 border-rose-200'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-100 p-5 sm:p-6 shadow-card space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-extrabold text-sm text-slateDark">Configure Student Logout Unlock Delay</h2>
              <p className="text-xs text-gray-400">
                Applies to new student logins immediately after saving
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <label className="block font-extrabold text-slateDark">
              Unlock Delay After Student Login (Seconds)
            </label>
            <input
              type="number"
              min="0"
              max="86400"
              required
              value={seconds}
              onChange={(e) => setSeconds(e.target.value)}
              placeholder="Enter seconds (e.g. 6)"
              className="w-full h-11 px-4 rounded-xl bg-appBg border border-slate-200 text-sm font-extrabold text-slateDark focus:border-brand focus:outline-none"
            />
            <p className="text-[11px] text-gray-400">
              Preview: <strong className="text-brand">{formatDurationLabel(seconds)}</strong>
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Quick Presets</p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const active = Number(seconds) === p.seconds;
                return (
                  <button
                    key={p.seconds}
                    type="button"
                    onClick={() => setSeconds(String(p.seconds))}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                      active
                        ? 'bg-brand text-white shadow-fab'
                        : 'bg-appBg text-slateDark hover:bg-brandSoft hover:text-brand border border-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60 transition"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Logout Timing'}
            </button>
          </div>
        </form>

        <div className="bg-white rounded-2xl border border-slate-100 p-5 sm:p-6 shadow-card space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-brandSoft text-brand flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-extrabold text-sm text-slateDark">Student Portal Behavior Preview</h3>
              <p className="text-xs text-gray-400">
                Current saved timing: manual Logout becomes available{' '}
                <strong className="text-slateDark">{formatDurationLabel(savedSeconds)}</strong> after login.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-appBg border border-slate-100 flex items-center justify-between text-xs">
            <span className="font-bold text-slateDark flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" /> Authenticated Portal Session
            </span>
            <span className="px-3 py-1 rounded-full font-extrabold bg-emerald-50 text-emerald-600">
              {savedSeconds === 0 ? 'Unlocked Immediately' : `Unlocks after ${savedSeconds}s`}
            </span>
          </div>

          <ul className="text-xs text-gray-500 space-y-2 list-disc list-inside">
            <li>Students stay logged in after the countdown finishes (no automatic force-logout).</li>
            <li>Manual <strong>Logout</strong> in the header and Student Profile remains locked until the configured timing passes.</li>
            <li>Set to <strong>0</strong> seconds to allow students to log out immediately, or set a custom duration (e.g. 30s, 5 min, 30 min).</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
