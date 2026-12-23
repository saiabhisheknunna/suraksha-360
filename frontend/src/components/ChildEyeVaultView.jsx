import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, GitMerge, Lock, ShieldCheck, Siren, Radio } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

const URGENCY_BADGE = {
  critical: 'bg-red-600 text-white',
  high: 'bg-amber-600 text-white',
  review: 'bg-blue-700 text-white',
};

export default function ChildEyeVaultView({ onOpenAuth, onSosUpdated }) {
  const { canAccessChildEye, user, login, authLoading } = useAuth();
  const [cases, setCases] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function loadCases() {
    if (!canAccessChildEye) return;
    try {
      const res = await apiFetch('/api/childeye/cases');
      setCases(res.cases || []);
      if (res.cases?.length > 0) {
        setSelected((prev) => {
          const match = prev && res.cases.find((c) => c.id === prev.id);
          return match || res.cases[0];
        });
      }
    } catch {
      // handled silently
    }
  }

  async function loadSosAlerts() {
    if (!canAccessChildEye) return;
    try {
      const res = await apiFetch('/api/childeye/sos');
      setSosAlerts(res.alerts || []);
    } catch {
      // handled silently
    }
  }

  useEffect(() => {
    loadCases();
    loadSosAlerts();
    if (!canAccessChildEye) return;
    const timer = setInterval(loadSosAlerts, 5000);
    return () => clearInterval(timer);
  }, [canAccessChildEye]);

  async function handleSosStatus(alertId, newStatus) {
    setSaving(true);
    try {
      await apiFetch(`/api/childeye/sos/${alertId}/acknowledge`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      await loadSosAlerts();
      if (onSosUpdated) onSosUpdated();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(newStatus) {
    if (!selected) return;
    setSaving(true);
    setFeedback('');
    try {
      await apiFetch(`/api/childeye/cases/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: newStatus,
          human_verified: true,
          assigned_officer: user?.full_name,
        }),
      });
      setFeedback(`Case updated to ${newStatus.replace('_', ' ')}`);
      await loadCases();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!selected || !noteText.trim() || !actionTaken.trim()) return;
    setSaving(true);
    setFeedback('');
    try {
      await apiFetch(`/api/childeye/cases/${selected.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({
          note_text: noteText,
          action_taken: actionTaken,
        }),
      });
      setNoteText('');
      setActionTaken('');
      setFeedback('Follow-up note saved.');
      await loadCases();
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!canAccessChildEye) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Authorized Child Protection Access Only
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            To protect children’s privacy, case records and sighting tips are only visible to verified Child Protection Officers and Command Admins.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => login('child.officer', 'suraksha123')}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              Sign in as Child Officer (Demo)
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Choose Another Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Child Protection Cases (ChildEye)</h1>
        <p className="text-sm text-slate-600 mt-1">
          Private case coordination, duplicate detection, and documented follow-up for authorized officers.
        </p>
      </div>

      {/* Live SOS Broadcast Notifications */}
      {sosAlerts.length > 0 && (
        <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-red-900">
              <Siren className="h-4 w-4 text-red-600" />
              Incoming ChildEye SOS Broadcasts
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                <Radio className="h-3 w-3" />
                {sosAlerts.filter((a) => a.status === 'active').length} Active
              </span>
            </div>
            <span className="text-xs text-red-700">Live broadcast feed (auto-refreshes every 5s)</span>
          </div>
          <div className="space-y-2">
            {sosAlerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-red-200 bg-white px-4 py-3"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-red-700">
                      {alert.alert_code}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {alert.zone_hint}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        alert.status === 'active'
                          ? 'bg-red-600 text-white'
                          : alert.status === 'resolved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {alert.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{alert.message}</p>
                  {alert.acknowledged_by && (
                    <p className="text-[11px] text-slate-500">
                      Handled by: <strong>{alert.acknowledged_by}</strong>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {alert.status === 'active' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSosStatus(alert.id, 'acknowledged')}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                    >
                      Acknowledge
                    </button>
                  )}
                  {alert.status !== 'dispatched' && alert.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSosStatus(alert.id, 'dispatched')}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      Dispatch Liaison
                    </button>
                  )}
                  {alert.status !== 'resolved' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSosStatus(alert.id, 'resolved')}
                      className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Case List */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 self-start">
          {cases.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 text-center">No cases found.</div>
          ) : (
            cases.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelected(c)}
                className={`w-full text-left p-4 hover:bg-slate-50 transition ${
                  selected?.id === c.id ? 'bg-blue-50/70' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    {c.case_code} · {c.report_type.replace('_', ' ')}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${URGENCY_BADGE[c.urgency_level] || 'bg-slate-600 text-white'}`}>
                    {c.urgency_level}
                  </span>
                </div>
                <div className="text-sm font-medium text-slate-900 mt-1 line-clamp-2">
                  {c.summary}
                </div>
                <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                  <span>{c.zone_hint}</span>
                  <span>·</span>
                  <span className="capitalize">{c.status.replace('_', ' ')}</span>
                  {c.related_case_ids?.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                      <GitMerge className="h-3 w-3" /> Related
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right: Selected Case Details */}
        <div className="lg:col-span-7 space-y-5">
          {selected ? (
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    {selected.case_code} · {selected.zone_hint}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 mt-0.5 capitalize">
                    {selected.report_type.replace('_', ' ')}
                  </h2>
                </div>
                {selected.human_verified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" /> Human Verified
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
                    Pending Human Review
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 rounded-lg p-3.5 border border-slate-200">
                {selected.summary}
              </p>

              {selected.related_case_ids?.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
                  <GitMerge className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>
                    Possible related reports detected: <strong>{selected.related_case_ids.join(', ')}</strong>
                  </span>
                </div>
              )}

              {/* Status Controls */}
              <div className="space-y-2 border-t border-slate-200 pt-4">
                <div className="text-xs font-semibold text-slate-700">Update Case Status</div>
                <div className="flex flex-wrap gap-2">
                  {['under_review', 'verified', 'coordinated', 'resolved'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={saving}
                      onClick={() => handleStatusChange(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border capitalize transition ${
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
                  <div className="inline-flex items-center gap-1 text-xs text-emerald-700 pt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {feedback}
                  </div>
                )}
              </div>

              {/* Follow-up Notes */}
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <FileText className="h-3.5 w-3.5 text-blue-700" />
                  Documented Follow-up Notes
                </div>

                <form onSubmit={handleAddNote} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value)}
                    placeholder="Action taken (e.g. Contacted local CWC team)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    required
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add case note..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    Save Follow-up Note
                  </button>
                </form>

                {selected.notes?.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {selected.notes.map((n) => (
                      <div key={n.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between font-medium text-slate-800">
                          <span>{n.action_taken}</span>
                          <span className="text-slate-500">{n.author_name}</span>
                        </div>
                        <p className="text-slate-600">{n.note_text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Select a case on the left to view details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
