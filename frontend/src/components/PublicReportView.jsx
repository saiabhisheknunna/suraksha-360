import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Lock, MapPin, Phone, AlertCircle, ArrowRight, Siren, Radio } from 'lucide-react';
import { apiFetch } from '../api';
import LeafletMap from './LeafletMap';

const PRESET_ZONES = [
  { name: 'Vignan Campus & Hostel Corridor', lat: 17.3465, lng: 78.5528 },
  { name: 'LB Nagar Transit Concourse', lat: 17.3457, lng: 78.5522 },
  { name: 'Dilsukhnagar Bus Bay', lat: 17.3688, lng: 78.5247 },
  { name: 'Kothapet Women Market Lane', lat: 17.3712, lng: 78.5398 },
];

export default function PublicReportView({ onReportCreated, onGoToMap }) {
  const [mode, setMode] = useState('infra'); // 'infra' | 'childeye'
  const [resources, setResources] = useState({ helplines: [], privacy_guarantees: [] });

  // Public Space Issue (SafeSight AI)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryHint, setCategoryHint] = useState('');
  const [zoneName, setZoneName] = useState(PRESET_ZONES[0].name);
  const [pickedLoc, setPickedLoc] = useState({ lat: PRESET_ZONES[0].lat, lng: PRESET_ZONES[0].lng });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState(null);
  const [cvPreview, setCvPreview] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submittingInfra, setSubmittingInfra] = useState(false);
  const [infraReceipt, setInfraReceipt] = useState(null);
  const [infraError, setInfraError] = useState('');

  // Child Protection (ChildEye)
  const [ceType, setCeType] = useState('sighting_tip');
  const [ceSummary, setCeSummary] = useState('');
  const [ceZone, setCeZone] = useState('LB Nagar Transit Concourse');
  const [ceUrgency, setCeUrgency] = useState('high');
  const [submittingCe, setSubmittingCe] = useState(false);
  const [ceReceipt, setCeReceipt] = useState(null);
  const [ceError, setCeError] = useState('');
  const [sosNote, setSosNote] = useState('');
  const [sendingSos, setSendingSos] = useState(false);
  const [sosReceipt, setSosReceipt] = useState(null);
  const [sosError, setSosError] = useState('');

  useEffect(() => {
    apiFetch('/api/childeye/resources')
      .then((res) => setResources(res))
      .catch(() => {});
  }, []);

  async function handleImageSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setAnalyzing(true);
    setCvPreview(null);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('description', description || title);
      fd.append('category_hint', categoryHint);
      const res = await apiFetch('/api/safesight/analyze-preview', {
        method: 'POST',
        body: fd,
      });
      setCvPreview(res.analysis);
    } catch {
      // Full submit will still analyze
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleInfraSubmit(e) {
    e.preventDefault();
    setInfraError('');
    setSubmittingInfra(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('category_hint', categoryHint);
      fd.append('latitude', String(pickedLoc.lat));
      fd.append('longitude', String(pickedLoc.lng));
      fd.append('zone_name', zoneName);
      if (imageFile) fd.append('image', imageFile);

      const res = await apiFetch('/api/safesight/reports', {
        method: 'POST',
        body: fd,
      });
      setInfraReceipt(res);
      setTitle('');
      setDescription('');
      setImageFile(null);
      setImagePreviewUrl(null);
      setCvPreview(null);
      if (onReportCreated) onReportCreated();
    } catch (err) {
      setInfraError(err.message);
    } finally {
      setSubmittingInfra(false);
    }
  }

  async function handleChildEyeSubmit(e) {
    e.preventDefault();
    setCeError('');
    setSubmittingCe(true);
    try {
      const res = await apiFetch('/api/childeye/public-submit', {
        method: 'POST',
        body: JSON.stringify({
          report_type: ceType,
          summary: ceSummary,
          zone_hint: ceZone,
          latitude: pickedLoc.lat,
          longitude: pickedLoc.lng,
          urgency_level: ceUrgency,
          reporter_channel: 'Citizen Protected Portal',
        }),
      });
      setCeReceipt(res);
      setCeSummary('');
    } catch (err) {
      setCeError(err.message);
    } finally {
      setSubmittingCe(false);
    }
  }

  async function handleTriggerSos() {
    setSosError('');
    setSendingSos(true);
    try {
      const res = await apiFetch('/api/childeye/sos', {
        method: 'POST',
        body: JSON.stringify({
          zone_hint: ceZone || 'LB Nagar Transit Concourse',
          latitude: pickedLoc.lat,
          longitude: pickedLoc.lng,
          message:
            sosNote.trim() ||
            'Immediate ChildEye SOS broadcast triggered from Protected Portal.',
        }),
      });
      setSosReceipt(res);
      setSosNote('');
      if (onReportCreated) onReportCreated();
    } catch (err) {
      setSosError(err.message);
    } finally {
      setSendingSos(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Simple Page Intro + Mode Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Report a Safety Concern</h1>
          <p className="text-sm text-slate-600 mt-1">
            Choose what you want to report. Public space issues go to municipal repair teams; child safety reports go privately to authorized officers.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 self-start">
          <button
            type="button"
            onClick={() => setMode('infra')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition ${
              mode === 'infra'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Public Space Issue
          </button>
          <button
            type="button"
            onClick={() => setMode('childeye')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition ${
              mode === 'childeye'
                ? 'bg-blue-700 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Child Protection
          </button>
        </div>
      </div>

      {mode === 'infra' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Form */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Public Infrastructure Report (SafeSight AI)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Report broken streetlights, damaged walkways, or unsafe public facilities.
              </p>
            </div>

            {infraReceipt && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Report Submitted ({infraReceipt.report?.tracking_code})
                  </span>
                  <button
                    type="button"
                    onClick={onGoToMap}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 underline hover:text-emerald-950"
                  >
                    View on Safety Map <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-xs text-emerald-700">
                  Detected: <strong>{infraReceipt.report?.category}</strong> · Risk Score:{' '}
                  <strong>{infraReceipt.report?.risk_score}/100</strong> ({infraReceipt.report?.risk_level})
                </p>
              </div>
            )}

            <form onSubmit={handleInfraSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  What is the issue?
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Streetlight not working near bus stop"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Area / Zone
                  </label>
                  <select
                    value={zoneName}
                    onChange={(e) => {
                      const z = PRESET_ZONES.find((item) => item.name === e.target.value);
                      setZoneName(e.target.value);
                      if (z) setPickedLoc({ lat: z.lat, lng: z.lng });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    {PRESET_ZONES.map((z) => (
                      <option key={z.name} value={z.name}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Category (Optional)
                  </label>
                  <select
                    value={categoryHint}
                    onChange={(e) => setCategoryHint(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Let AI detect from photo/text</option>
                    <option value="Damaged Streetlight">Damaged Streetlight</option>
                    <option value="Broken Pathway">Broken Pathway</option>
                    <option value="Blocked Walkway / Obstruction">Blocked Walkway</option>
                    <option value="Unsafe Public Facility">Unsafe Public Facility</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Details
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the problem and any nearby landmark..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Photo (Optional — AI will check for visible defects)
                </label>
                <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600 cursor-pointer hover:bg-slate-100 transition">
                  <Camera className="h-4 w-4 text-slate-500" />
                  <span>{imageFile ? imageFile.name : 'Click to upload a photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                </label>

                {imagePreviewUrl && (
                  <div className="mt-3 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <img
                      src={imagePreviewUrl}
                      alt="Preview"
                      className="h-16 w-16 rounded-md object-cover border border-slate-200"
                    />
                    <div className="text-xs space-y-1">
                      {analyzing ? (
                        <span className="text-slate-600">Analyzing photo...</span>
                      ) : cvPreview ? (
                        <>
                          <div className="font-semibold text-slate-800">
                            AI Preview: {cvPreview.detected_defect}
                          </div>
                          <div className="text-slate-600">
                            Confidence: {Math.round((cvPreview.confidence || 0) * 100)}% · Estimated Risk:{' '}
                            {cvPreview.estimated_risk_score}/100
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-500">Photo attached.</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {infraError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {infraError}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingInfra}
                className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition"
              >
                {submittingInfra ? 'Submitting...' : 'Submit Public Space Report'}
              </button>
            </form>
          </div>

          {/* Right: Map Picker */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3 self-start">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <MapPin className="h-4 w-4 text-blue-700" />
                Pin Location on Map
              </div>
              <span className="text-xs text-slate-500">
                {pickedLoc.lat}, {pickedLoc.lng}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Click anywhere on the map to adjust the exact spot.
            </p>
            <div className="rounded-lg overflow-hidden border border-slate-200">
              <LeafletMap
                pickMode={true}
                pickedLocation={pickedLoc}
                onPickLocation={(lat, lng) => setPickedLoc({ lat, lng })}
                showHeatmap={false}
                heightClass="h-[360px]"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: ChildEye Private Form */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 space-y-5">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 flex items-start gap-2.5">
              <Lock className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
              <div className="text-xs text-blue-900 leading-relaxed">
                <strong>Private &amp; Protected:</strong> Child-protection reports are never shown publicly. No child names, photos, or live locations are displayed on any public page.
              </div>
            </div>

            {/* ChildEye Instant SOS Broadcast */}
            <div className="rounded-xl border-2 border-red-300 bg-red-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-red-900">
                  <Siren className="h-4 w-4 text-red-600" />
                  ChildEye Emergency SOS Broadcast
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                  <Radio className="h-3 w-3" />
                  Alerts CWC Officers &amp; Command
                </span>
              </div>
              <p className="text-xs text-red-800 leading-relaxed">
                Send an immediate high-priority broadcast notification to all on-duty Child Protection Officers and Command Leads with your selected zone.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={sosNote}
                  onChange={(e) => setSosNote(e.target.value)}
                  placeholder="Optional quick note (e.g., Unaccompanied child at Gate 2)"
                  className="flex-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:border-red-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sendingSos}
                  onClick={handleTriggerSos}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer shrink-0"
                >
                  <Siren className="h-4 w-4" />
                  {sendingSos ? 'Broadcasting SOS...' : 'Send SOS Broadcast'}
                </button>
              </div>
              {sosError && (
                <div className="text-xs font-medium text-red-700">{sosError}</div>
              )}
              {sosReceipt && (
                <div className="rounded-lg border border-red-200 bg-white p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-red-700">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    SOS Broadcast Sent · {sosReceipt.alert_code}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Notified: {sosReceipt.broadcast_targets?.join(' · ')}. {sosReceipt.emergency_reminder}
                  </p>
                </div>
              )}
            </div>

            {ceReceipt && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Protected Report Logged ({ceReceipt.case?.case_code})
                </div>
                <p className="text-xs text-emerald-700">
                  Routed privately to authorized Child Protection Officers for review.
                </p>
              </div>
            )}

            <form onSubmit={handleChildEyeSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Report Type
                  </label>
                  <select
                    value={ceType}
                    onChange={(e) => setCeType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="sighting_tip">Potential Sighting Tip</option>
                    <option value="missing_report">Missing Child Report</option>
                    <option value="support_request">Child Support / Help Request</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Urgency
                  </label>
                  <select
                    value={ceUrgency}
                    onChange={(e) => setCeUrgency(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-blue-600 focus:outline-none"
                  >
                    <option value="critical">Critical (Immediate attention)</option>
                    <option value="high">High</option>
                    <option value="review">Needs Review</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Area or Landmark
                </label>
                <input
                  type="text"
                  required
                  value={ceZone}
                  onChange={(e) => setCeZone(e.target.value)}
                  placeholder="e.g. Near LB Nagar Metro Gate 2"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Information Summary
                </label>
                <textarea
                  rows={4}
                  required
                  value={ceSummary}
                  onChange={(e) => setCeSummary(e.target.value)}
                  placeholder="Share relevant details (time, location, description)..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              {ceError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {ceError}
                </div>
              )}

              <button
                type="submit"
                disabled={submittingCe}
                className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition"
              >
                {submittingCe ? 'Submitting Privately...' : 'Submit Private Child-Protection Report'}
              </button>
            </form>
          </div>

          {/* Right: Verified Helplines */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Phone className="h-4 w-4 text-rose-600" />
                Verified Support Helplines
              </div>
              <div className="divide-y divide-slate-100">
                {(resources.helplines || []).map((h) => (
                  <div key={h.number} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{h.name}</div>
                      <div className="text-xs text-slate-500">{h.scope}</div>
                    </div>
                    <span className="text-sm font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md">
                      {h.number}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
              <p className="text-xs text-amber-900 leading-relaxed">
                This platform supports case coordination and prevention. In an active emergency, please call <strong>112</strong> or <strong>1098</strong> right away.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
