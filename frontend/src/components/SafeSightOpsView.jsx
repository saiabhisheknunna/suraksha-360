import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, MapPin, Wrench } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';
import LeafletMap from './LeafletMap';

const STATUS_STYLE = {
  reported: 'bg-red-50 text-red-700 border-red-200',
  triaged: 'bg-amber-50 text-amber-700 border-amber-200',
  assigned: 'bg-sky-50 text-sky-700 border-sky-200',
  in_repair: 'bg-blue-50 text-blue-700 border-blue-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const RISK_STYLE = {
  critical: 'bg-red-600 text-white',
  high: 'bg-amber-600 text-white',
  moderate: 'bg-blue-600 text-white',
  low: 'bg-emerald-600 text-white',
};

export default function SafeSightOpsView({ refreshKey, onOpenAuth }) {
  const { canManageInfra } = useAuth();
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [riskFilter, setRiskFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [teamInput, setTeamInput] = useState('');
  const [updating, setUpdating] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function loadReports() {
    try {
      const params = new URLSearchParams();
      if (riskFilter !== 'all') params.set('risk_filter', riskFilter);
      if (statusFilter !== 'all') params.set('status_filter', statusFilter);
      const data = await apiFetch(`/api/safesight/reports?${params.toString()}`);
      setReports(data.reports || []);
      if (data.reports?.length > 0) {
        setSelected((prev) => {
          const match = prev && data.reports.find((r) => r.id === prev.id);
          return match || data.reports[0];
        });
      } else {
        setSelected(null);
      }
    } catch {
      // handled silently
    }
  }

  useEffect(() => {
    loadReports();
  }, [riskFilter, statusFilter, refreshKey]);

  useEffect(() => {
    if (selected) {
      setTeamInput(selected.assigned_team || 'Municipal Rapid Crew');
      setFeedback('');
    }
  }, [selected?.id]);

  async function handleStatusUpdate(newStatus) {
    if (!selected) return;
    setUpdating(true);
    setFeedback('');
    try {
      await apiFetch(`/api/safesight/reports/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          assigned_team: teamInput || null,
        }),
      });
      setFeedback(`Updated to ${newStatus.replace('_', ' ')}`);
      await loadReports();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header & Simple Filters */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Safety Map &amp; Repairs</h1>
          <p className="text-sm text-slate-600 mt-1">
            Public infrastructure issues analyzed by SafeSight AI and prioritized for repair.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="all">All Risk Levels</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="moderate">Moderate</option>
            <option value="low">Low</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="triaged">Triaged</option>
            <option value="assigned">Assigned</option>
            <option value="in_repair">In Repair</option>
            <option value="resolved">Resolved</option>
          </select>

          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showHeatmap}
              onChange={(e) => setShowHeatmap(e.target.checked)}
              className="rounded border-slate-300 text-blue-700"
            />
            Risk Heatmap
          </label>
        </div>
      </div>

      {/* Map + Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Map */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-slate-700">
              Showing {reports.length} reported location{reports.length === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Critical</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> High</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Resolved</span>
            </div>
          </div>

          <div className="rounded-lg overflow-hidden border border-slate-200">
            <LeafletMap
              reports={reports}
              selectedId={selected?.id}
              onSelectReport={(r) => setSelected(r)}
              showHeatmap={showHeatmap}
              heightClass="h-[460px]"
            />
          </div>
        </div>

        {/* Right: Report List & Selected Detail */}
        <div className="lg:col-span-5 space-y-4">
          {/* Selected Report Card */}
          {selected ? (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-slate-500">
                    {selected.tracking_code} · {selected.category}
                  </span>
                  <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                    {selected.title}
                  </h2>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${RISK_STYLE[selected.risk_level] || 'bg-slate-600 text-white'}`}>
                  {selected.risk_score}/100
                </span>
              </div>

              {selected.image_path && (
                <img
                  src={selected.image_path}
                  alt={selected.title}
                  className="w-full h-40 object-cover rounded-lg border border-slate-200"
                />
              )}

              <p className="text-sm text-slate-600">{selected.description}</p>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-md">
                  <MapPin className="h-3.5 w-3.5" /> {selected.zone_name}
                </span>
                <span className={`px-2.5 py-1 rounded-md border font-medium capitalize ${STATUS_STYLE[selected.status] || ''}`}>
                  {selected.status?.replace('_', ' ')}
                </span>
                {selected.recurrence_count > 1 && (
                  <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-md">
                    {selected.recurrence_count} repeated reports
                  </span>
                )}
              </div>

              {/* Authority Action Controls */}
              <div className="border-t border-slate-200 pt-4">
                {canManageInfra ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Wrench className="h-3.5 w-3.5 text-blue-700" />
                      Update Repair Status
                    </div>
                    <input
                      type="text"
                      value={teamInput}
                      onChange={(e) => setTeamInput(e.target.value)}
                      placeholder="Assigned repair team"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['triaged', 'assigned', 'in_repair', 'resolved'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={updating}
                          onClick={() => handleStatusUpdate(st)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border capitalize transition ${
                            selected.status === st
                              ? 'bg-blue-700 text-white border-blue-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                    {feedback && (
                      <div className="inline-flex items-center gap-1 text-xs text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> {feedback}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5" />
                      Municipal staff can update repair status.
                    </span>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="text-blue-700 font-medium hover:underline"
                    >
                      Sign in
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
              No reports match your filter.
            </div>
          )}

          {/* Compact List */}
          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-[240px] overflow-y-auto">
            {reports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelected(rep)}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition ${
                  selected?.id === rep.id ? 'bg-blue-50/60' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{rep.title}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {rep.tracking_code} · {rep.zone_name}
                  </div>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${RISK_STYLE[rep.risk_level] || 'bg-slate-600 text-white'}`}>
                  {rep.risk_score}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
