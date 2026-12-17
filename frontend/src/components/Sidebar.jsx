import React from 'react';
import { NavLink } from 'react-router-dom';
import { X, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Sidebar({ items, isOpen, onClose, portalTitle }) {
  const { darkMode, toggleDarkMode } = useAuth();

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slateDark/45 backdrop-blur-[2px] lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-68 bg-white border-r border-slate-200/70 flex flex-col transition-transform duration-200 shadow-card no-print ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top Brand Block with refined academic indigo gradient */}
        <div className="hero-gradient text-white px-5 py-5 flex items-center justify-between rounded-br-[28px] shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white shadow-card flex items-center justify-center shrink-0">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="3" width="7.5" height="7.5" rx="2.2" fill="#4F5FEF" />
                <circle cx="17.2" cy="6.8" r="3.8" fill="#7D8BFF" />
                <circle cx="6.8" cy="17.2" r="3.8" fill="#7D8BFF" />
                <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2.2" fill="#4F5FEF" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">AU CSE SEDMS</p>
              <p className="text-[11px] font-semibold text-indigo-200">{portalTitle}</p>
            </div>
          </div>
          <button onClick={onClose} className="lg:hidden p-1 text-slate-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto no-scrollbar py-4 px-3 space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-[13px] transition-all ${
                    isActive
                      ? 'bg-brand text-white font-bold shadow-fab'
                      : 'text-gray-500 font-semibold hover:bg-brandSoft hover:text-brand'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <button
            onClick={toggleDarkMode}
            className="w-full px-3.5 py-2.5 rounded-2xl bg-appBg hover:bg-brandSoft text-slateDark text-xs font-bold flex items-center justify-between transition"
          >
            <span className="flex items-center gap-2">
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-brand" />}
              Appearance
            </span>
            <span className="text-[11px] text-brand">{darkMode ? 'Dark' : 'Light'}</span>
          </button>

          <div className="px-2 text-[11px] text-gray-400">
            <p className="font-bold text-slateDark">Annamalai University</p>
            <p>Computer Science Engineering</p>
          </div>
        </div>
      </aside>
    </>
  );
}
