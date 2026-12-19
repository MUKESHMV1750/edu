import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, User, ShieldCheck, ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import eduImg from '../assets/edu.webp';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState('student');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const applyDemo = (r, id, pwd) => {
    setRole(r);
    setIdentifier(id);
    setPassword(pwd);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login({ identifier, password, role });
      navigate(`/${user.role}`);
    } catch (err) {
      const serverError = err.response?.data?.error;
      if (serverError) {
        setError(serverError);
      } else if (err.code === 'ERR_NETWORK' || !err.response) {
        setError(
          err.message && !err.message.includes('Network Error')
            ? err.message
            : 'Cannot connect to the backend API. Ensure the backend server is running and VITE_API_URL is configured.'
        );
      } else {
        setError(`Login failed (HTTP ${err.response.status}). Please verify your credentials.`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 bg-white rounded-[36px] shadow-phone overflow-hidden border border-white">
        {/* Left Onboarding Visual Panel matching Screen 1 */}
        <div className="onboarding-bg p-6 sm:p-8 lg:p-10 flex flex-col justify-between relative overflow-hidden">
          <div>
            {/* Institution Logo */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-white shadow-card flex items-center justify-center overflow-hidden p-1 shrink-0">
                <img
                  src="https://aufeatlibrary.github.io/new%20image/logo.png"
                  alt="Annamalai University Logo"
                  loading="eager"
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-brand">Annamalai University</p>
                <p className="text-xs font-bold text-slateDark">Department of CSE — SEDMS</p>
              </div>
            </div>

            <h1 className="text-3xl sm:text-[34px] font-extrabold text-slateDark leading-[1.16] tracking-tight">
              Your Academic Life,<br />
              <span className="text-brand">Organized</span><br />
              in One Place
            </h1>
            <p className="text-xs sm:text-[13px] text-gray-500 mt-3 leading-relaxed max-w-md">
              Track your attendance, manage assignments, join live PPT classes, and download your official academic report — all in one unified dashboard.
            </p>
          </div>

          {/* Login Illustration */}
          <div className="my-4 flex items-center justify-center">
            <img
              src={eduImg}
              alt="EduSync — Integrated Smart Academic Management"
              width="840"
              height="560"
              decoding="async"
              fetchPriority="high"
              className="w-full max-w-[420px] object-contain rounded-2xl bg-white p-2.5 shadow-card"
            />
          </div>

          <div className="pt-4 border-t border-indigo-100 space-y-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-brand flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Quick Demo Accounts
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyDemo('student', 'AU2026001', '2006-05-14')}
                className="text-left p-2.5 rounded-2xl bg-white hover:bg-brandSoft border border-indigo-100 shadow-card transition"
              >
                <p className="text-xs font-extrabold text-slateDark">Student</p>
                <p className="text-[11px] font-semibold text-brand">AU2026001</p>
                <p className="text-[10px] text-gray-400">2006-05-14</p>
              </button>
              <button
                type="button"
                onClick={() => applyDemo('staff', 'STF001', 'Staff@2026')}
                className="text-left p-2.5 rounded-2xl bg-white hover:bg-brandSoft border border-indigo-100 shadow-card transition"
              >
                <p className="text-xs font-extrabold text-slateDark">Staff</p>
                <p className="text-[11px] font-semibold text-brand">STF001</p>
                <p className="text-[10px] text-gray-400">Staff@2026</p>
              </button>
              <button
                type="button"
                onClick={() => applyDemo('admin', 'admin', 'Admin@2026')}
                className="text-left p-2.5 rounded-2xl bg-white hover:bg-brandSoft border border-indigo-100 shadow-card transition"
              >
                <p className="text-xs font-extrabold text-slateDark">Admin</p>
                <p className="text-[11px] font-semibold text-brand">admin</p>
                <p className="text-[10px] text-gray-400">Admin@2026</p>
              </button>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="p-6 sm:p-8 lg:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold text-slateDark">Sign in to SEDMS</h2>
            <p className="text-xs text-gray-400 mt-1">Select your portal role and enter your credentials</p>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 bg-appBg rounded-full mb-6 border border-slate-100">
            {['student', 'staff', 'admin'].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => { setRole(r); setError(''); }}
                className={`py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${
                  role === r
                    ? 'bg-brand text-white shadow-fab'
                    : 'text-gray-500 hover:text-slateDark'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slateDark mb-1.5">
                {role === 'student' ? 'Register Number' : role === 'staff' ? 'Staff ID or Email' : 'Admin Username or Email'}
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === 'student' ? 'e.g. AU2026001' : role === 'staff' ? 'e.g. STF001' : 'e.g. admin'}
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-appBg border border-slate-200/80 text-sm text-slateDark placeholder-gray-400 focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slateDark mb-1.5">
                {role === 'student' ? 'Date of Birth (YYYY-MM-DD / DD-MM-YYYY) or Password' : 'Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={role === 'student' ? 'YYYY-MM-DD (e.g. 2006-05-14)' : 'Enter your password'}
                  className="w-full h-11 pl-10 pr-4 rounded-2xl bg-appBg border border-slate-200/80 text-sm text-slateDark placeholder-gray-400 focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-full bg-slateDark hover:bg-brandDark text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-60"
            >
              {loading ? 'Authenticating...' : 'Get Started / Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 flex items-center gap-2 text-xs text-gray-400">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Role-based access control & encrypted credentials enabled.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
