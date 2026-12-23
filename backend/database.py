import json
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from ai_engine import analyze_infrastructure_image, compute_infrastructure_risk, generate_synthetic_sample_image
from auth import hash_password

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "suraksha360.db")
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            full_name TEXT NOT NULL,
            role TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            badge_id TEXT NOT NULL,
            department TEXT NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS infrastructure_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tracking_code TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            zone_name TEXT NOT NULL,
            image_url TEXT,
            cv_analysis_json TEXT NOT NULL,
            risk_score INTEGER NOT NULL,
            risk_level TEXT NOT NULL,
            risk_breakdown_json TEXT NOT NULL,
            recurrence_count INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'reported',
            assigned_team TEXT,
            reported_by TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS child_cases (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            case_code TEXT UNIQUE NOT NULL,
            report_type TEXT NOT NULL,
            summary TEXT NOT NULL,
            zone_hint TEXT NOT NULL,
            latitude REAL,
            longitude REAL,
            urgency_level TEXT NOT NULL,
            human_verified INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'intake',
            duplicate_cluster_id TEXT,
            similarity_score REAL,
            assigned_officer TEXT,
            reporter_channel TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS case_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            case_id INTEGER NOT NULL,
            author_name TEXT NOT NULL,
            author_role TEXT NOT NULL,
            note_text TEXT NOT NULL,
            action_taken TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY(case_id) REFERENCES child_cases(id)
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor_username TEXT NOT NULL,
            actor_role TEXT NOT NULL,
            action TEXT NOT NULL,
            target_type TEXT NOT NULL,
            target_id TEXT NOT NULL,
            details TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS sos_alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alert_code TEXT UNIQUE NOT NULL,
            zone_hint TEXT NOT NULL,
            latitude REAL,
            longitude REAL,
            message TEXT NOT NULL,
            triggered_by TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'active',
            acknowledged_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
    """)

    conn.commit()
    seed_if_empty(conn)
    conn.close()


def _iso_hours_ago(hours: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")


def seed_if_empty(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    user_count = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if user_count == 0:
        demo_users = [
            ("citizen.demo", "Ananya Rao (Citizen)", "public", hash_password("suraksha123"), "PUB-1042", "Community Reporter"),
            ("municipal.eng", "Vikram Reddy (Municipal Eng.)", "authority", hash_password("suraksha123"), "GHMC-408", "Civic Infrastructure & Lighting"),
            ("child.officer", "Dr. Kavitha Sharma (CPO)", "caseworker", hash_password("suraksha123"), "CWC-119", "Child Protection Unit"),
            ("admin.cmd", "S. Nair (Command Lead)", "admin", hash_password("suraksha123"), "CMD-001", "Suraksha 360 Operations"),
        ]
        cur.executemany(
            "INSERT INTO users (username, full_name, role, password_hash, badge_id, department) VALUES (?, ?, ?, ?, ?, ?)",
            demo_users,
        )

    infra_count = cur.execute("SELECT COUNT(*) FROM infrastructure_reports").fetchone()[0]
    if infra_count == 0:
        samples = [
            {
                "code": "SS-2026-0841",
                "title": "Non-functional LED streetlight near Women's Hostel Gate",
                "desc": "Three consecutive street lamps have been out for 4 nights along the hostel approach road, creating a dark blind spot.",
                "cat": "Damaged Streetlight",
                "lat": 17.3457,
                "lng": 78.5522,
                "zone": "Vignan Campus & Hostel Corridor",
                "img": "sample_streetlight_1.jpg",
                "kind": "streetlight",
                "rec": 4,
                "status": "assigned",
                "team": "Electrical Rapid Crew B",
                "hours": 38,
            },
            {
                "code": "SS-2026-0842",
                "title": "Deep footpath crater & cracked paving outside Metro Exit B",
                "desc": "Broken concrete slabs and deep pothole on the pedestrian sidewalk forcing commuters onto the main carriageway.",
                "cat": "Broken Pathway / Pothole",
                "lat": 17.3502,
                "lng": 78.5568,
                "zone": "LB Nagar Metro Junction",
                "img": "sample_pathway_1.jpg",
                "kind": "pathway",
                "rec": 3,
                "status": "triaged",
                "team": "Ward 14 Civil Maintenance",
                "hours": 24,
            },
            {
                "code": "SS-2026-0843",
                "title": "Construction debris blocking school pedestrian walkway",
                "desc": "Unmarked concrete blocks and rubble obstructing the entire pedestrian path near Government High School.",
                "cat": "Blocked Walkway / Obstruction",
                "lat": 17.3418,
                "lng": 78.5484,
                "zone": "Govt. School & Bus Stop Zone",
                "img": "sample_obstruction_1.jpg",
                "kind": "obstruction",
                "rec": 2,
                "status": "reported",
                "team": None,
                "hours": 9,
            },
            {
                "code": "SS-2026-0844",
                "title": "Unlit bus shelter & damaged boundary railing",
                "desc": "Public bus shelter lighting is disconnected and metal railing is corroded near evening market.",
                "cat": "Unsafe Public Facility",
                "lat": 17.3489,
                "lng": 78.5441,
                "zone": "Dilsukhnagar Market Transit Hub",
                "img": "sample_facility_1.jpg",
                "kind": "facility",
                "rec": 3,
                "status": "in_repair",
                "team": "Transit Facility Squad 2",
                "hours": 52,
            },
            {
                "code": "SS-2026-0845",
                "title": "Flickering lamp post at pedestrian underpass entrance",
                "desc": "Intermittent streetlight failure causing low-visibility blind spot after 7 PM.",
                "cat": "Damaged Streetlight",
                "lat": 17.3463,
                "lng": 78.5535,
                "zone": "Vignan Campus & Hostel Corridor",
                "img": "sample_streetlight_2.jpg",
                "kind": "streetlight",
                "rec": 2,
                "status": "resolved",
                "team": "Electrical Rapid Crew A",
                "hours": 96,
            },
        ]

        for s in samples:
            img_path = os.path.join(UPLOAD_DIR, s["img"])
            generate_synthetic_sample_image(img_path, s["kind"])
            with open(img_path, "rb") as f:
                cv_res = analyze_infrastructure_image(f.read(), s["desc"], s["cat"])
            risk = compute_infrastructure_risk(cv_res["severity_points"], s["rec"], s["zone"], s["hours"])
            ts = _iso_hours_ago(s["hours"])
            cur.execute(
                """
                INSERT INTO infrastructure_reports (
                    tracking_code, title, description, category, latitude, longitude, zone_name,
                    image_url, cv_analysis_json, risk_score, risk_level, risk_breakdown_json,
                    recurrence_count, status, assigned_team, reported_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    s["code"], s["title"], s["desc"], cv_res["defect_class"], s["lat"], s["lng"], s["zone"],
                    f"/uploads/{s['img']}", json.dumps(cv_res), risk["risk_score"], risk["risk_level"],
                    json.dumps(risk["breakdown"]), s["rec"], s["status"], s["team"], "citizen.demo", ts, ts
                ),
            )

    case_count = cur.execute("SELECT COUNT(*) FROM child_cases").fetchone()[0]
    if case_count == 0:
        synthetic_cases = [
            (
                "CE-2026-0411", "missing_report",
                "[SYNTHETIC DEMO] Unaccompanied minor reported near East Bus Terminal concourse; uniform description logged for CWC verification.",
                "Sector 4 Transit Concourse (Restricted)", 17.3505, 78.5572, "critical", 1, "coordinated", "CLU-401", 0.89,
                "Dr. Kavitha Sharma (CPO)", "Authorized Helpline Intake", _iso_hours_ago(14), _iso_hours_ago(3)
            ),
            (
                "CE-2026-0412", "sighting_tip",
                "[SYNTHETIC DEMO] Potential sighting tip near East Bus Terminal ticket counter matching uniform & backpack description from earlier intake.",
                "Sector 4 Transit Concourse (Restricted)", 17.3501, 78.5565, "high", 1, "under_review", "CLU-401", 0.86,
                "Dr. Kavitha Sharma (CPO)", "Citizen Protected Tip", _iso_hours_ago(6), _iso_hours_ago(2)
            ),
            (
                "CE-2026-0413", "support_request",
                "[SYNTHETIC DEMO] School counselor requested safe-transit accompaniment & family outreach check for adolescent commuter.",
                "South School Ward 9 (Restricted)", 17.3422, 78.5490, "review", 1, "intake", None, None,
                "Unassigned", "School Liaison Portal", _iso_hours_ago(4), _iso_hours_ago(4)
            ),
        ]
        cur.executemany(
            """
            INSERT INTO child_cases (
                case_code, report_type, summary, zone_hint, latitude, longitude,
                urgency_level, human_verified, status, duplicate_cluster_id,
                similarity_score, assigned_officer, reporter_channel, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            synthetic_cases,
        )

        cur.execute(
            """
            INSERT INTO case_notes (case_id, author_name, author_role, note_text, action_taken, created_at)
            VALUES (1, 'Dr. Kavitha Sharma (CPO)', 'caseworker',
            'Coordinated with Station Child Helpdesk and local 1098 liaison. Sighting CE-2026-0412 linked via NLP + geo-proximity.',
            'Dispatched CWC Liaison & Verified CCTV Request', ?)
            """,
            (_iso_hours_ago(2),),
        )

    audit_count = cur.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
    if audit_count == 0:
        logs = [
            ("child.officer", "caseworker", "LINK_RELATED_SIGHTING", "child_case", "CE-2026-0412", "Linked sighting tip to cluster CLU-401 (similarity 0.86)", _iso_hours_ago(2)),
            ("municipal.eng", "authority", "ASSIGN_REPAIR_CREW", "infrastructure", "SS-2026-0841", "Assigned Electrical Rapid Crew B (Risk Score 84)", _iso_hours_ago(12)),
            ("admin.cmd", "admin", "PRIVACY_AUDIT_CHECK", "system", "CHILDEYE-VAULT", "Verified zero public exposure of child records", _iso_hours_ago(1)),
        ]
        cur.executemany(
            "INSERT INTO audit_logs (actor_username, actor_role, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            logs,
        )

    conn.commit()


def log_audit(actor_username: str, actor_role: str, action: str, target_type: str, target_id: str, details: str) -> None:
    conn = get_connection()
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    conn.execute(
        "INSERT INTO audit_logs (actor_username, actor_role, action, target_type, target_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (actor_username, actor_role, action, target_type, target_id, details, ts),
    )
    conn.commit()
    conn.close()
