import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { Lock } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function IntelligenceAuditView({ refreshKey, onOpenAuth }) {
  const { canViewAudit } = useAuth();
  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    apiFetch('/api/analytics/overview')
      .then((res) => setOverview(res))
      .catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    if (!canViewAudit) {
      setLogs([]);
      return;
    }
    apiFetch('/api/audit-logs')
      .then((res) => setLogs(res.logs || []))
      .catch(() => {});
  }, [canViewAudit, refreshKey]);

  const kpis = overview?.kpis || {
    total_infra_reports: 0,
    critical_infra: 0,
    resolved_infra: 0,
    avg_risk_score: 0,
    child_cases_active: 0,
    child_cases_coordinated: 0,
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Overview &amp; Activity Logs</h1>
        <p className="text-sm text-slate-600 mt-1">
          Summary of reported infrastructure issues, risk trends, and system activity.
        </p>
      </div>

      {/* Simple Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">Total Infra Reports</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{kpis.total_infra_reports}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">Critical Issues</div>
          <div className="text-2xl font-bold text-red-600 mt-1">{kpis.critical_infra}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">Resolved Issues</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{kpis.resolved_infra}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">Protected Child Cases</div>
          <div className="text-2xl font-bold text-blue-700 mt-1">{kpis.child_cases_active}</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Issues by Category</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.category_stats || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Weekly Reports vs Resolved</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overview?.trend_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="reported" name="Reported" stroke="#1d4ed8" strokeWidth={2} />
                <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#059669" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent Activity Log</h2>
          {!canViewAudit && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Sign in as staff to view
            </button>
          )}
        </div>

        {canViewAudit ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">User</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-4 py-2.5 font-medium">Details</th>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{log.actor_username}</td>
                    <td className="px-4 py-2.5 text-slate-600">{log.actor_role}</td>
                    <td className="px-4 py-2.5 text-slate-700">{log.action}</td>
                    <td className="px-4 py-2.5 text-slate-600">{log.detail}</td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{log.created_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Lock className="h-4 w-4 text-slate-400" />
            Activity logs are restricted to signed-in Municipal, Child Protection, or Admin staff.
          </div>
        )}
      </div>
    </div>
  );
}
