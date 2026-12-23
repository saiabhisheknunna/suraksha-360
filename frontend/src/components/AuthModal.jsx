import React, { useEffect, useState } from 'react';
import { X, Lock } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function AuthModal({ open, onClose }) {
  const { login, authLoading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('suraksha123');
  const [accounts, setAccounts] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    apiFetch('/api/auth/demo-accounts')
      .then((res) => setAccounts(res.accounts || []))
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleQuickRole(accUsername) {
    setError('');
    setUsername(accUsername);
    try {
      await login(accUsername, 'suraksha123');
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">Sign in to SURAKSHA 360</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-2.5">
              Quick Demo Sign In (1 click)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {accounts.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  disabled={authLoading}
                  onClick={() => handleQuickRole(acc.username)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left hover:border-blue-500 hover:bg-blue-50 transition"
                >
                  <div className="text-xs font-semibold text-slate-900">{acc.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{acc.username}</div>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-4">
            <p className="text-xs font-medium text-slate-500">Or enter credentials</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. child.officer"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-500">Demo password: suraksha123</span>
              <button
                type="submit"
                disabled={authLoading}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {authLoading ? 'Signing in...' : 'Sign In'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
