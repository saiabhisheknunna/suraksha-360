import React from 'react';
import { Phone, Shield, LogIn, LogOut, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const ROLE_LABELS = {
  public: 'Citizen',
  authority: 'Municipal Staff',
  caseworker: 'Child Officer',
  admin: 'Admin',
};

export default function TopCommandBar({ activeTab, setActiveTab, onOpenAuth, activeSosCount = 0 }) {
  const { user, role, logout, canAccessChildEye } = useAuth();

  const navItems = [
    { id: 'report', label: 'Report an Issue' },
    { id: 'safesight', label: 'Safety Map & Repairs' },
    { id: 'childeye', label: 'Child Protection', lock: !canAccessChildEye },
    { id: 'intelligence', label: 'Overview & Logs' },
  ];

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      {/* Emergency Helplines */}
      <div className="bg-slate-900 text-slate-200 text-xs py-1.5 px-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-medium text-white">
              <Phone className="h-3.5 w-3.5 text-rose-400" />
              Helplines:
            </span>
            <span>Emergency <strong className="text-white">112</strong></span>
            <span>Childline <strong className="text-white">1098</strong></span>
            <span>Women Helpline <strong className="text-white">181</strong></span>
          </div>
          <span className="text-slate-400">
            For immediate danger, please call emergency services directly.
          </span>
        </div>
      </div>

      {/* Main Header */}
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="h-9 w-9 rounded-lg bg-blue-700 text-white flex items-center justify-center">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 leading-tight">
              SURAKSHA 360
            </div>
            <div className="text-xs text-slate-500">
              SafeSight AI &amp; ChildEye
            </div>
          </div>
        </button>

        {/* Simple Navigation */}
        <nav className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.label}
                {item.id === 'childeye' && activeSosCount > 0 && (
                  <span className="ml-1.5 inline-flex items-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white animate-pulse">
                    {activeSosCount} SOS
                  </span>
                )}
                {item.lock && (
                  <span className="ml-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                    Staff
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User / Sign In */}
        <div className="flex items-center gap-2">
          {user ? (
            <>
              <div className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-lg text-xs">
                <User className="h-3.5 w-3.5 text-slate-600" />
                <span className="font-medium text-slate-800">{user.full_name}</span>
                <span className="text-slate-500">({ROLE_LABELS[role] || role})</span>
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Switch
              </button>
              <button
                type="button"
                onClick={logout}
                className="p-1.5 text-slate-500 border border-slate-300 rounded-lg hover:text-red-600 hover:bg-red-50"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 bg-blue-700 text-white px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-blue-800 transition"
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
