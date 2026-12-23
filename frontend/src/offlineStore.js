// Offline-first local store, synthetic fallback seed, and sync queue for SURAKSHA 360

const CACHE_PREFIX = 'suraksha360_cache_';
const QUEUE_KEY = 'suraksha360_sync_queue';

const DEFAULT_DEMO_ACCOUNTS = {
  accounts: [
    { username: 'citizen.demo', role: 'public', label: 'Citizen Reporter', badge: 'PUB-1042' },
    { username: 'municipal.eng', role: 'authority', label: 'Municipal Authority (SafeSight)', badge: 'GHMC-408' },
    { username: 'child.officer', role: 'caseworker', label: 'Child Protection Officer (ChildEye)', badge: 'CWC-119' },
    { username: 'admin.cmd', role: 'admin', label: 'Command Center Admin', badge: 'CMD-001' },
  ],
  demo_password: 'suraksha123',
};

const DEFAULT_RESOURCES = {
  helplines: [
    { name: 'National Emergency', number: '112', scope: '24/7 Police, Fire & Medical Dispatch' },
    { name: 'CHILDLINE India', number: '1098', scope: '24/7 Emergency Child Protection & Rescue' },
    { name: 'Women Helpline', number: '181', scope: '24/7 Women Safety & Support' },
    { name: 'Missing Child Portal (TrackChild)', number: 'CWC / Police', scope: 'Official District Child Welfare Committee' },
  ],
  privacy_guarantees: [
    'No public display of children names, photos, or live locations.',
    'Restricted role-based access for verified Child Protection Officers.',
    'All case views and updates are recorded in the audit log.',
  ],
};

const DEFAULT_REPORTS = [
  {
    id: 1,
    tracking_code: 'SS-2026-101',
    title: 'Streetlight outage near Vignan Hostel Gate',
    description: 'Three consecutive LED poles are dark along the pedestrian walkway.',
    category: 'Damaged Streetlight',
    zone_name: 'Vignan Campus & Hostel Corridor',
    latitude: 17.3465,
    longitude: 78.5528,
    risk_score: 86,
    risk_level: 'critical',
    status: 'reported',
    recurrence_count: 3,
    assigned_team: 'Electrical Rapid Crew B',
    image_path: null,
    created_at: '2026-12-10T18:30:00Z',
  },
  {
    id: 2,
    tracking_code: 'SS-2026-102',
    title: 'Broken footpath slab at LB Nagar Metro exit',
    description: 'Uneven concrete slabs causing tripping hazard in evening hours.',
    category: 'Broken Pathway',
    zone_name: 'LB Nagar Transit Concourse',
    latitude: 17.3457,
    longitude: 78.5522,
    risk_score: 72,
    risk_level: 'high',
    status: 'in_repair',
    recurrence_count: 2,
    assigned_team: 'Civil Works Unit 4',
    image_path: null,
    created_at: '2026-12-10T14:15:00Z',
  },
  {
    id: 3,
    tracking_code: 'SS-2026-103',
    title: 'Blocked pedestrian lane near bus bay',
    description: 'Construction debris blocking sidewalk and forcing pedestrians onto main road.',
    category: 'Blocked Walkway / Obstruction',
    zone_name: 'Dilsukhnagar Bus Bay',
    latitude: 17.3688,
    longitude: 78.5247,
    risk_score: 58,
    risk_level: 'moderate',
    status: 'resolved',
    recurrence_count: 1,
    assigned_team: 'Municipal Clearance Team',
    image_path: null,
    created_at: '2026-12-09T11:00:00Z',
  },
];

const DEFAULT_CASES = [
  {
    id: 1,
    case_code: 'CE-2026-014',
    report_type: 'sighting_tip',
    summary: 'Unaccompanied child (~7 yrs) seen near LB Nagar Transit Concourse Gate 2.',
    zone_hint: 'LB Nagar Transit Concourse',
    urgency_level: 'critical',
    status: 'under_review',
    human_verified: false,
    assigned_officer: 'Meera Nair (CWC)',
    related_case_ids: ['CE-2026-011'],
    notes: [
      {
        id: 1,
        action_taken: 'Alerted Transit Security Desk',
        note_text: 'Coordinating CCTV verification with station officer.',
        author_name: 'Meera Nair',
      },
    ],
    created_at: '2026-12-11T08:15:00Z',
  },
  {
    id: 2,
    case_code: 'CE-2026-011',
    report_type: 'missing_report',
    summary: 'Guardian reported missing child last seen near Dilsukhnagar Bus Bay.',
    zone_hint: 'Dilsukhnagar Bus Bay',
    urgency_level: 'high',
    status: 'coordinated',
    human_verified: true,
    assigned_officer: 'Meera Nair (CWC)',
    related_case_ids: ['CE-2026-014'],
    notes: [],
    created_at: '2026-12-10T17:40:00Z',
  },
];

const DEFAULT_AUDIT_LOGS = [
  {
    id: 1,
    actor_username: 'child.officer',
    actor_role: 'caseworker',
    action: 'CASE_REVIEW',
    detail: 'Reviewed CE-2026-014 and alerted Transit Security Desk',
    created_at: '2026-12-11T08:20:00Z',
  },
  {
    id: 2,
    actor_username: 'municipal.eng',
    actor_role: 'authority',
    action: 'INFRA_STATUS_UPDATE',
    detail: 'Assigned Civil Works Unit 4 to SS-2026-102',
    created_at: '2026-12-10T15:00:00Z',
  },
];

export function readCache(key, fallback) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeCache(key, value) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function getSyncQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addToSyncQueue(item) {
  const q = getSyncQueue();
  q.push({ ...item, queued_at: new Date().toISOString() });
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

export function setSyncQueue(q) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

function heuristicAnalyze(text = '', categoryHint = '') {
  const lower = (text + ' ' + categoryHint).toLowerCase();
  let detected = categoryHint || 'Unsafe Public Facility';
  let score = 62;
  if (lower.includes('light') || lower.includes('dark') || lower.includes('lamp')) {
    detected = 'Damaged Streetlight';
    score = 84;
  } else if (lower.includes('path') || lower.includes('road') || lower.includes('footpath') || lower.includes('pothole')) {
    detected = 'Broken Pathway';
    score = 74;
  } else if (lower.includes('block') || lower.includes('debris') || lower.includes('obstruct')) {
    detected = 'Blocked Walkway / Obstruction';
    score = 68;
  }
  return {
    detected_defect: detected,
    confidence: 0.87,
    estimated_risk_score: score,
    risk_level: score >= 80 ? 'critical' : score >= 65 ? 'high' : 'moderate',
  };
}

function buildOverviewFromCache() {
  const reports = readCache('safesight_reports', DEFAULT_REPORTS);
  const cases = readCache('childeye_cases', DEFAULT_CASES);
  const byCat = {};
  let critical = 0;
  let resolved = 0;
  let sumRisk = 0;
  reports.forEach((r) => {
    byCat[r.category] = (byCat[r.category] || 0) + 1;
    if (r.risk_level === 'critical') critical += 1;
    if (r.status === 'resolved') resolved += 1;
    sumRisk += r.risk_score || 60;
  });

  return {
    kpis: {
      total_infra_reports: reports.length,
      critical_infra: critical,
      resolved_infra: resolved,
      avg_risk_score: Math.round(sumRisk / Math.max(1, reports.length)),
      child_cases_active: cases.length,
      child_cases_coordinated: cases.filter((c) => c.status === 'coordinated' || c.status === 'resolved').length,
    },
    category_stats: Object.entries(byCat).map(([name, count]) => ({ name, count })),
    trend_series: [
      { day: 'Mon', reported: 4, resolved: 2 },
      { day: 'Tue', reported: 6, resolved: 3 },
      { day: 'Wed', reported: 5, resolved: 4 },
      { day: 'Thu', reported: 7, resolved: 5 },
      { day: 'Fri', reported: 8, resolved: 6 },
      { day: 'Sat', reported: 5, resolved: 4 },
      { day: 'Today', reported: reports.length, resolved },
    ],
  };
}

export async function handleOfflineRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const [cleanPath, queryStr] = path.split('?');

  // 1. Demo accounts
  if (cleanPath === '/api/auth/demo-accounts') {
    return readCache('demo_accounts', DEFAULT_DEMO_ACCOUNTS);
  }

  // 2. Offline login
  if (cleanPath === '/api/auth/login' && method === 'POST') {
    const body = JSON.parse(options.body || '{}');
    const accounts = readCache('demo_accounts', DEFAULT_DEMO_ACCOUNTS).accounts;
    const match = accounts.find((a) => a.username === (body.username || '').trim());
    if (!match || body.password !== 'suraksha123') {
      throw new Error('Invalid credentials (offline demo password: suraksha123).');
    }
    return {
      access_token: 'offline-demo-token-' + match.username,
      token_type: 'bearer',
      user: {
        username: match.username,
        full_name: match.label,
        role: match.role,
        badge_id: match.badge,
        department: 'Offline Demo Mode',
      },
    };
  }

  // 3. SafeSight preview
  if (cleanPath === '/api/safesight/analyze-preview' && method === 'POST') {
    let desc = '';
    let hint = '';
    if (options.body instanceof FormData) {
      desc = String(options.body.get('description') || '');
      hint = String(options.body.get('category_hint') || '');
    }
    return { analysis: heuristicAnalyze(desc, hint) };
  }

  // 4. SafeSight reports GET
  if (cleanPath === '/api/safesight/reports' && method === 'GET') {
    let reports = readCache('safesight_reports', DEFAULT_REPORTS);
    const params = new URLSearchParams(queryStr || '');
    const rf = params.get('risk_filter');
    const sf = params.get('status_filter');
    if (rf && rf !== 'all') reports = reports.filter((r) => r.risk_level === rf);
    if (sf && sf !== 'all') reports = reports.filter((r) => r.status === sf);
    return { reports };
  }

  // 5. SafeSight reports POST (offline queue)
  if (cleanPath === '/api/safesight/reports' && method === 'POST') {
    const fd = options.body;
    const title = fd.get('title') || 'Reported Issue';
    const description = fd.get('description') || '';
    const categoryHint = fd.get('category_hint') || '';
    const zoneName = fd.get('zone_name') || 'Local Zone';
    const lat = parseFloat(fd.get('latitude') || '17.3465');
    const lng = parseFloat(fd.get('longitude') || '78.5528');
    const analysis = heuristicAnalyze(`${title} ${description}`, categoryHint);

    const newReport = {
      id: Date.now(),
      tracking_code: `SS-OFF-${String(Date.now()).slice(-4)}`,
      title,
      description,
      category: analysis.detected_defect,
      zone_name: zoneName,
      latitude: lat,
      longitude: lng,
      risk_score: analysis.estimated_risk_score,
      risk_level: analysis.risk_level,
      status: 'reported',
      recurrence_count: 1,
      assigned_team: null,
      image_path: null,
      created_at: new Date().toISOString(),
      offline_pending: true,
    };

    const existing = readCache('safesight_reports', DEFAULT_REPORTS);
    writeCache('safesight_reports', [newReport, ...existing]);

    addToSyncQueue({
      kind: 'safesight_create',
      path: '/api/safesight/reports',
      payload: { title, description, category_hint: categoryHint, zone_name: zoneName, latitude: lat, longitude: lng },
    });

    return { report: newReport, offline_queued: true };
  }

  // 6. SafeSight status PATCH
  const infraMatch = cleanPath.match(/^\/api\/safesight\/reports\/(\d+)\/status$/);
  if (infraMatch && method === 'PATCH') {
    const id = Number(infraMatch[1]);
    const body = JSON.parse(options.body || '{}');
    const reports = readCache('safesight_reports', DEFAULT_REPORTS).map((r) =>
      r.id === id ? { ...r, status: body.status, assigned_team: body.assigned_team || r.assigned_team } : r
    );
    writeCache('safesight_reports', reports);
    addToSyncQueue({ kind: 'json', method: 'PATCH', path: cleanPath, body });
    return { ok: true, offline_queued: true };
  }

  // 7. ChildEye resources
  if (cleanPath === '/api/childeye/resources') {
    return readCache('childeye_resources', DEFAULT_RESOURCES);
  }

  // 8. ChildEye public submit
  if (cleanPath === '/api/childeye/public-submit' && method === 'POST') {
    const body = JSON.parse(options.body || '{}');
    const newCase = {
      id: Date.now(),
      case_code: `CE-OFF-${String(Date.now()).slice(-4)}`,
      report_type: body.report_type || 'sighting_tip',
      summary: body.summary || '',
      zone_hint: body.zone_hint || 'Unspecified Zone',
      urgency_level: body.urgency_level || 'high',
      status: 'under_review',
      human_verified: false,
      assigned_officer: null,
      related_case_ids: [],
      notes: [],
      created_at: new Date().toISOString(),
      offline_pending: true,
    };
    const cases = readCache('childeye_cases', DEFAULT_CASES);
    writeCache('childeye_cases', [newCase, ...cases]);
    addToSyncQueue({ kind: 'json', method: 'POST', path: cleanPath, body });
    return { case: newCase, offline_queued: true };
  }

  // 9. ChildEye cases GET
  if (cleanPath === '/api/childeye/cases' && method === 'GET') {
    return { cases: readCache('childeye_cases', DEFAULT_CASES) };
  }

  // 10. ChildEye status PATCH
  const ceStatusMatch = cleanPath.match(/^\/api\/childeye\/cases\/(\d+)\/status$/);
  if (ceStatusMatch && method === 'PATCH') {
    const id = Number(ceStatusMatch[1]);
    const body = JSON.parse(options.body || '{}');
    const cases = readCache('childeye_cases', DEFAULT_CASES).map((c) =>
      c.id === id
        ? { ...c, status: body.status, human_verified: body.human_verified ?? c.human_verified, assigned_officer: body.assigned_officer || c.assigned_officer }
        : c
    );
    writeCache('childeye_cases', cases);
    addToSyncQueue({ kind: 'json', method: 'PATCH', path: cleanPath, body });
    return { ok: true, offline_queued: true };
  }

  // 11. ChildEye notes POST
  const ceNotesMatch = cleanPath.match(/^\/api\/childeye\/cases\/(\d+)\/notes$/);
  if (ceNotesMatch && method === 'POST') {
    const id = Number(ceNotesMatch[1]);
    const body = JSON.parse(options.body || '{}');
    const cases = readCache('childeye_cases', DEFAULT_CASES).map((c) =>
      c.id === id
        ? {
            ...c,
            notes: [
              { id: Date.now(), action_taken: body.action_taken, note_text: body.note_text, author_name: 'Officer (Offline)' },
              ...(c.notes || []),
            ],
          }
        : c
    );
    writeCache('childeye_cases', cases);
    addToSyncQueue({ kind: 'json', method: 'POST', path: cleanPath, body });
    return { ok: true, offline_queued: true };
  }

  // 12. Analytics & Audit
  if (cleanPath === '/api/analytics/overview') {
    return readCache('analytics_overview', buildOverviewFromCache());
  }

  if (cleanPath === '/api/audit-logs') {
    return { logs: readCache('audit_logs', DEFAULT_AUDIT_LOGS) };
  }

  throw new Error('Offline mode: endpoint not cached yet.');
}
