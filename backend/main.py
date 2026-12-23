import json
import os
import random
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from ai_engine import analyze_infrastructure_image, compute_infrastructure_risk, find_related_reports
from auth import (
    create_access_token,
    get_current_user,
    get_optional_user,
    require_roles,
    verify_password,
)
from database import UPLOAD_DIR, get_connection, init_db, log_audit

app = FastAPI(
    title="SURAKSHA 360 API",
    description="Women & Child Protection and Safety Intelligence Platform (ChildEye + SafeSight AI)",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


class LoginRequest(BaseModel):
    username: str
    password: str


class InfraStatusUpdate(BaseModel):
    status: str
    assigned_team: Optional[str] = None


class ChildCaseSubmit(BaseModel):
    report_type: str  # missing_report | sighting_tip | support_request
    summary: str
    zone_hint: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    urgency_level: str = "high"
    reporter_channel: str = "Web Protected Intake"


class ChildCaseStatusUpdate(BaseModel):
    status: str
    urgency_level: Optional[str] = None
    assigned_officer: Optional[str] = None
    human_verified: Optional[bool] = None


class CaseNoteCreate(BaseModel):
    note_text: str
    action_taken: str


class SosAlertCreate(BaseModel):
    zone_hint: str = "LB Nagar Transit Concourse"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    message: str = "Immediate SOS assistance requested via ChildEye Protected Portal."


class SosAcknowledgeUpdate(BaseModel):
    status: str = "acknowledged"  # acknowledged | dispatched | resolved


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@app.get("/api/health")
def health():
    return {"status": "ok", "platform": "SURAKSHA 360", "modules": ["ChildEye", "SafeSight AI"]}


@app.get("/api/auth/demo-accounts")
def demo_accounts():
    return {
        "accounts": [
            {"username": "citizen.demo", "role": "public", "label": "Citizen Reporter", "badge": "PUB-1042"},
            {"username": "municipal.eng", "role": "authority", "label": "Municipal Authority (SafeSight)", "badge": "GHMC-408"},
            {"username": "child.officer", "role": "caseworker", "label": "Child Protection Officer (ChildEye)", "badge": "CWC-119"},
            {"username": "admin.cmd", "role": "admin", "label": "Command Center Admin", "badge": "CMD-001"},
        ],
        "demo_password": "suraksha123",
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest):
    conn = get_connection()
    user = conn.execute("SELECT * FROM users WHERE username = ?", (payload.username.strip(),)).fetchone()
    conn.close()
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")

    token = create_access_token(
        user_id=user["id"],
        username=user["username"],
        role=user["role"],
        full_name=user["full_name"],
        badge_id=user["badge_id"],
    )
    log_audit(user["username"], user["role"], "USER_SIGN_IN", "auth", user["username"], "Authenticated session started")
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "username": user["username"],
            "full_name": user["full_name"],
            "role": user["role"],
            "badge_id": user["badge_id"],
            "department": user["department"],
        },
    }


@app.get("/api/auth/me")
def me(user: dict = Depends(get_current_user)):
    return {"user": user}


# -------------------- SAFESIGHT AI (INFRASTRUCTURE) --------------------

@app.post("/api/safesight/analyze-preview")
async def analyze_preview(
    image: Optional[UploadFile] = File(None),
    description: str = Form(""),
    category_hint: str = Form(""),
):
    img_bytes = await image.read() if image else None
    result = analyze_infrastructure_image(img_bytes, description, category_hint)
    return {"analysis": result}


@app.get("/api/safesight/reports")
def list_infra_reports(status_filter: Optional[str] = None, risk_filter: Optional[str] = None):
    conn = get_connection()
    rows = conn.execute("SELECT * FROM infrastructure_reports ORDER BY risk_score DESC, id DESC").fetchall()
    conn.close()
    items = []
    for r in rows:
        item = dict(r)
        item["cv_analysis"] = json.loads(item.pop("cv_analysis_json"))
        item["risk_breakdown"] = json.loads(item.pop("risk_breakdown_json"))
        if status_filter and status_filter != "all" and item["status"] != status_filter:
            continue
        if risk_filter and risk_filter != "all" and item["risk_level"] != risk_filter:
            continue
        items.append(item)
    return {"reports": items, "total": len(items)}


@app.post("/api/safesight/reports")
async def create_infra_report(
    title: str = Form(...),
    description: str = Form(...),
    category_hint: str = Form(""),
    latitude: float = Form(...),
    longitude: float = Form(...),
    zone_name: str = Form("General Civic Ward"),
    image: Optional[UploadFile] = File(None),
    user: Optional[dict] = Depends(get_optional_user),
):
    img_bytes = None
    image_url = None
    if image and image.filename:
        img_bytes = await image.read()
        ext = os.path.splitext(image.filename)[1].lower() or ".jpg"
        if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
            ext = ".jpg"
        fname = f"infra_{uuid.uuid4().hex[:10]}{ext}"
        fpath = os.path.join(UPLOAD_DIR, fname)
        with open(fpath, "wb") as f:
            f.write(img_bytes)
        image_url = f"/uploads/{fname}"

    cv_res = analyze_infrastructure_image(img_bytes, f"{title} {description}", category_hint)

    conn = get_connection()
    existing = [dict(r) for r in conn.execute("SELECT id, tracking_code, title, description, latitude, longitude FROM infrastructure_reports").fetchall()]
    related = find_related_reports(f"{title} {description}", latitude, longitude, existing, text_key="description")
    recurrence_count = 1 + len(related)

    risk = compute_infrastructure_risk(cv_res["severity_points"], recurrence_count, zone_name, age_hours=1.0)
    tracking_code = f"SS-2026-{random.randint(1000, 9999)}"
    ts = _now_iso()
    reporter = user["username"] if user else "public.anonymous"

    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO infrastructure_reports (
            tracking_code, title, description, category, latitude, longitude, zone_name,
            image_url, cv_analysis_json, risk_score, risk_level, risk_breakdown_json,
            recurrence_count, status, assigned_team, reported_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            tracking_code,
            title.strip(),
            description.strip(),
            cv_res["defect_class"],
            latitude,
            longitude,
            zone_name.strip(),
            image_url,
            json.dumps(cv_res),
            risk["risk_score"],
            risk["risk_level"],
            json.dumps(risk["breakdown"]),
            recurrence_count,
            "reported",
            None,
            reporter,
            ts,
            ts,
        ),
    )
    new_id = cur.lastrowid
    conn.commit()
    conn.close()

    log_audit(reporter, user["role"] if user else "public", "SUBMIT_INFRA_REPORT", "infrastructure", tracking_code, f"CV={cv_res['defect_class']}, Risk={risk['risk_score']}")
    return {
        "id": new_id,
        "tracking_code": tracking_code,
        "defect_class": cv_res["defect_class"],
        "risk_score": risk["risk_score"],
        "risk_level": risk["risk_level"],
        "related_reports": related,
        "cv_analysis": cv_res,
    }


@app.patch("/api/safesight/reports/{report_id}/status")
def update_infra_status(
    report_id: int,
    payload: InfraStatusUpdate,
    user: dict = Depends(require_roles(["authority", "admin"])),
):
    allowed = {"reported", "triaged", "assigned", "in_repair", "resolved"}
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail="Invalid workflow status.")
    conn = get_connection()
    row = conn.execute("SELECT tracking_code FROM infrastructure_reports WHERE id = ?", (report_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Report not found.")

    ts = _now_iso()
    conn.execute(
        "UPDATE infrastructure_reports SET status = ?, assigned_team = COALESCE(?, assigned_team), updated_at = ? WHERE id = ?",
        (payload.status, payload.assigned_team, ts, report_id),
    )
    conn.commit()
    conn.close()

    log_audit(user["username"], user["role"], "UPDATE_INFRA_STATUS", "infrastructure", row["tracking_code"], f"status={payload.status}, team={payload.assigned_team}")
    return {"ok": True, "tracking_code": row["tracking_code"], "status": payload.status}


# -------------------- CHILDEYE (RESTRICTED PROTECTION MODULE) --------------------

@app.get("/api/childeye/resources")
def childeye_public_resources():
    return {
        "helplines": [
            {"name": "Emergency Response Support System", "number": "112", "availability": "24x7 National Emergency"},
            {"name": "CHILDLINE India", "number": "1098", "availability": "24x7 Free Child Protection Helpline"},
            {"name": "Women Helpline", "number": "181", "availability": "24x7 Support & Rescue"},
            {"name": "National Commission for Protection of Child Rights", "number": "1800-121-2830", "availability": "Toll-Free Guidance"},
        ],
        "privacy_guarantees": [
            "No public child profiles, photographs, or personal identities are ever displayed.",
            "No public live-location tracking of minors or protected reporters.",
            "All sightings and protection intakes are routed exclusively to role-verified Child Protection Officers.",
            "SURAKSHA 360 supports coordination and does not replace emergency services (112 / 1098).",
        ],
    }


@app.post("/api/childeye/public-submit")
def submit_child_report(payload: ChildCaseSubmit, user: Optional[dict] = Depends(get_optional_user)):
    """
    Allows citizens or counselors to submit a protected ChildEye report or sighting tip.
    Returns ONLY a confidential receipt reference — never exposes other cases or public records.
    """
    conn = get_connection()
    existing = [dict(r) for r in conn.execute("SELECT id, case_code, summary, latitude, longitude, duplicate_cluster_id FROM child_cases").fetchall()]
    related = find_related_reports(payload.summary, payload.latitude, payload.longitude, existing, text_key="summary", threshold=0.24)

    cluster_id = None
    sim_score = None
    if related:
        top = related[0]
        sim_score = top["similarity"]
        matched_row = next((e for e in existing if e["id"] == top["id"]), None)
        cluster_id = matched_row["duplicate_cluster_id"] if matched_row and matched_row["duplicate_cluster_id"] else f"CLU-{random.randint(410, 899)}"

    case_code = f"CE-2026-{random.randint(1000, 9999)}"
    ts = _now_iso()
    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO child_cases (
            case_code, report_type, summary, zone_hint, latitude, longitude,
            urgency_level, human_verified, status, duplicate_cluster_id,
            similarity_score, assigned_officer, reporter_channel, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            case_code,
            payload.report_type,
            payload.summary.strip(),
            payload.zone_hint.strip(),
            payload.latitude,
            payload.longitude,
            payload.urgency_level if payload.urgency_level in {"critical", "high", "review"} else "high",
            0,
            "intake",
            cluster_id,
            sim_score,
            "Pending CWC Triage",
            payload.reporter_channel,
            ts,
            ts,
        ),
    )
    conn.commit()
    conn.close()

    actor = user["username"] if user else "protected.intake"
    log_audit(actor, user["role"] if user else "public", "SUBMIT_CHILDEYE_INTAKE", "child_case", case_code, f"type={payload.report_type}, cluster={cluster_id or 'none'}")

    return {
        "receipt_code": case_code,
        "status": "Routed to Authorized Child Protection Review",
        "privacy_notice": "Record encrypted and restricted to verified Child Protection Officers. Call 112 or 1098 immediately for active emergencies.",
    }


@app.get("/api/childeye/cases")
def list_child_cases(user: dict = Depends(require_roles(["caseworker", "admin"]))):
    conn = get_connection()
    rows = conn.execute("SELECT * FROM child_cases ORDER BY id DESC").fetchall()
    cases = []
    for r in rows:
        c = dict(r)
        notes = conn.execute("SELECT * FROM case_notes WHERE case_id = ? ORDER BY id DESC", (c["id"],)).fetchall()
        c["notes"] = [dict(n) for n in notes]
        cases.append(c)
    conn.close()
    log_audit(user["username"], user["role"], "VIEW_RESTRICTED_CASES", "child_case", "ALL", f"Viewed {len(cases)} restricted cases")
    return {"cases": cases}


@app.post("/api/childeye/sos")
def trigger_childeye_sos(payload: SosAlertCreate, user: Optional[dict] = Depends(get_optional_user)):
    """
    Triggers an urgent SOS broadcast notification to all verified Child Protection Officers
    and Command Center Leads without exposing any child identity publicly.
    """
    alert_code = f"SOS-2026-{random.randint(1000, 9999)}"
    ts = _now_iso()
    actor = user["username"] if user else "citizen.sos"
    conn = get_connection()
    conn.execute(
        """
        INSERT INTO sos_alerts (
            alert_code, zone_hint, latitude, longitude, message,
            triggered_by, status, acknowledged_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            alert_code,
            payload.zone_hint.strip() or "Unspecified Zone",
            payload.latitude,
            payload.longitude,
            payload.message.strip() or "Immediate SOS assistance requested.",
            actor,
            "active",
            None,
            ts,
            ts,
        ),
    )
    conn.commit()
    conn.close()

    log_audit(
        actor,
        user["role"] if user else "public",
        "TRIGGER_CHILDEYE_SOS",
        "sos_alert",
        alert_code,
        f"SOS broadcast sent for zone={payload.zone_hint}",
    )
    return {
        "alert_code": alert_code,
        "status": "broadcast_sent",
        "broadcast_targets": ["Child Protection Unit (CWC-119)", "Command Center Lead (CMD-001)"],
        "emergency_reminder": "For immediate physical danger, also call 112 (Emergency) or 1098 (CHILDLINE).",
        "created_at": ts,
    }


@app.get("/api/childeye/sos")
def list_childeye_sos(user: dict = Depends(require_roles(["caseworker", "admin"]))):
    conn = get_connection()
    rows = conn.execute("SELECT * FROM sos_alerts ORDER BY id DESC LIMIT 20").fetchall()
    conn.close()
    alerts = [dict(r) for r in rows]
    active_count = sum(1 for a in alerts if a["status"] == "active")
    return {"alerts": alerts, "active_count": active_count}


@app.patch("/api/childeye/sos/{alert_id}/acknowledge")
def acknowledge_childeye_sos(
    alert_id: int,
    payload: SosAcknowledgeUpdate,
    user: dict = Depends(require_roles(["caseworker", "admin"])),
):
    allowed = {"acknowledged", "dispatched", "resolved"}
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail="Invalid SOS status.")
    conn = get_connection()
    row = conn.execute("SELECT alert_code FROM sos_alerts WHERE id = ?", (alert_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="SOS alert not found.")
    ts = _now_iso()
    conn.execute(
        "UPDATE sos_alerts SET status = ?, acknowledged_by = ?, updated_at = ? WHERE id = ?",
        (payload.status, user["full_name"], ts, alert_id),
    )
    conn.commit()
    conn.close()
    log_audit(
        user["username"],
        user["role"],
        "UPDATE_CHILDEYE_SOS",
        "sos_alert",
        row["alert_code"],
        f"status={payload.status}",
    )
    return {"ok": True, "alert_code": row["alert_code"], "status": payload.status}


@app.patch("/api/childeye/cases/{case_id}/status")
def update_child_case(
    case_id: int,
    payload: ChildCaseStatusUpdate,
    user: dict = Depends(require_roles(["caseworker", "admin"])),
):
    conn = get_connection()
    row = conn.execute("SELECT case_code FROM child_cases WHERE id = ?", (case_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Case not found.")
    ts = _now_iso()
    conn.execute(
        """
        UPDATE child_cases
        SET status = ?,
            urgency_level = COALESCE(?, urgency_level),
            assigned_officer = COALESCE(?, assigned_officer),
            human_verified = COALESCE(?, human_verified),
            updated_at = ?
        WHERE id = ?
        """,
        (
            payload.status,
            payload.urgency_level,
            payload.assigned_officer,
            1 if payload.human_verified else None,
            ts,
            case_id,
        ),
    )
    conn.commit()
    conn.close()
    log_audit(user["username"], user["role"], "UPDATE_CHILDEYE_CASE", "child_case", row["case_code"], f"status={payload.status}, verified={payload.human_verified}")
    return {"ok": True, "case_code": row["case_code"]}


@app.post("/api/childeye/cases/{case_id}/notes")
def add_case_note(
    case_id: int,
    payload: CaseNoteCreate,
    user: dict = Depends(require_roles(["caseworker", "admin"])),
):
    conn = get_connection()
    row = conn.execute("SELECT case_code FROM child_cases WHERE id = ?", (case_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Case not found.")
    ts = _now_iso()
    conn.execute(
        "INSERT INTO case_notes (case_id, author_name, author_role, note_text, action_taken, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        (case_id, user["full_name"], user["role"], payload.note_text.strip(), payload.action_taken.strip(), ts),
    )
    conn.execute("UPDATE child_cases SET updated_at = ?, human_verified = 1 WHERE id = ?", (ts, case_id))
    conn.commit()
    conn.close()
    log_audit(user["username"], user["role"], "ADD_CASE_FOLLOWUP", "child_case", row["case_code"], payload.action_taken.strip())
    return {"ok": True}


# -------------------- UNIFIED INTELLIGENCE & AUDIT --------------------

@app.get("/api/analytics/overview")
def analytics_overview():
    conn = get_connection()
    infra = [dict(r) for r in conn.execute("SELECT * FROM infrastructure_reports").fetchall()]
    child_total = conn.execute("SELECT COUNT(*) FROM child_cases").fetchone()[0]
    child_coordinated = conn.execute("SELECT COUNT(*) FROM child_cases WHERE status IN ('coordinated', 'resolved')").fetchone()[0]
    conn.close()

    by_category = {}
    by_zone = {}
    resolved_count = 0
    critical_count = 0

    for r in infra:
        cat = r["category"]
        by_category[cat] = by_category.get(cat, 0) + 1
        zone = r["zone_name"]
        if zone not in by_zone:
            by_zone[zone] = {"zone": zone.split(" ")[0] + " " + (zone.split(" ")[1] if len(zone.split(" ")) > 1 else ""), "fullZone": zone, "open": 0, "resolved": 0, "avgRisk": 0, "totalRisk": 0, "count": 0}
        by_zone[zone]["count"] += 1
        by_zone[zone]["totalRisk"] += r["risk_score"]
        if r["status"] == "resolved":
            resolved_count += 1
            by_zone[zone]["resolved"] += 1
        else:
            by_zone[zone]["open"] += 1
        if r["risk_level"] == "critical":
            critical_count += 1

    zone_stats = []
    for z in by_zone.values():
        z["avgRisk"] = round(z["totalRisk"] / max(1, z["count"]))
        zone_stats.append(z)

    category_stats = [{"name": k, "count": v} for k, v in by_category.items()]

    trend_series = [
        {"day": "Mon", "reported": 4, "resolved": 2, "riskIndex": 64},
        {"day": "Tue", "reported": 6, "resolved": 3, "riskIndex": 69},
        {"day": "Wed", "reported": 5, "resolved": 4, "riskIndex": 62},
        {"day": "Thu", "reported": 7, "resolved": 5, "riskIndex": 67},
        {"day": "Fri", "reported": 8, "resolved": 6, "riskIndex": 61},
        {"day": "Sat", "reported": 5, "resolved": 4, "riskIndex": 56},
        {"day": "Today", "reported": len(infra), "resolved": resolved_count, "riskIndex": round(sum(r["risk_score"] for r in infra) / max(1, len(infra)))},
    ]

    return {
        "kpis": {
            "total_infra_reports": len(infra),
            "critical_infra": critical_count,
            "resolved_infra": resolved_count,
            "avg_risk_score": round(sum(r["risk_score"] for r in infra) / max(1, len(infra))),
            "child_cases_active": child_total,
            "child_cases_coordinated": child_coordinated,
        },
        "category_stats": category_stats,
        "zone_stats": zone_stats,
        "trend_series": trend_series,
    }


@app.get("/api/audit-logs")
def get_audit_logs(user: dict = Depends(require_roles(["authority", "caseworker", "admin"]))):
    conn = get_connection()
    rows = conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 40").fetchall()
    conn.close()
    return {"logs": [dict(r) for r in rows]}
