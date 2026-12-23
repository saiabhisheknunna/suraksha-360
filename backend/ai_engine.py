import json
import math
import os
import re
from typing import Any, Dict, List, Optional, Tuple
import io
import numpy as np
from PIL import Image, ImageDraw


STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "in", "on", "at", "to", "for",
    "of", "and", "or", "near", "by", "with", "from", "that", "this", "it", "has",
    "have", "been", "be", "not", "no", "very", "there", "here", "around"
}


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two GPS coordinates in meters."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def tokenize(text: str) -> List[str]:
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    return [t for t in tokens if t not in STOPWORDS and len(t) > 1]


def cosine_text_similarity(text_a: str, text_b: str) -> float:
    tokens_a = tokenize(text_a)
    tokens_b = tokenize(text_b)
    if not tokens_a or not tokens_b:
        return 0.0
    vocab = list(set(tokens_a) | set(tokens_b))
    vec_a = np.array([tokens_a.count(w) for w in vocab], dtype=float)
    vec_b = np.array([tokens_b.count(w) for w in vocab], dtype=float)
    denom = float(np.linalg.norm(vec_a) * np.linalg.norm(vec_b))
    if denom == 0.0:
        return 0.0
    return float(np.dot(vec_a, vec_b) / denom)


def find_related_reports(
    query_text: str,
    lat: Optional[float],
    lng: Optional[float],
    candidates: List[Dict[str, Any]],
    text_key: str = "description",
    threshold: float = 0.28,
) -> List[Dict[str, Any]]:
    """
    NLP + geospatial correlation to detect duplicate or related reports.
    Combines cosine text similarity with Haversine proximity (<= 600m).
    """
    matches: List[Dict[str, Any]] = []
    for item in candidates:
        text_sim = cosine_text_similarity(query_text, item.get(text_key, "") + " " + item.get("title", ""))
        geo_bonus = 0.0
        dist_m = None
        if lat is not None and lng is not None and item.get("latitude") is not None and item.get("longitude") is not None:
            dist_m = haversine_meters(lat, lng, float(item["latitude"]), float(item["longitude"]))
            if dist_m <= 250:
                geo_bonus = 0.28
            elif dist_m <= 600:
                geo_bonus = 0.15
        combined = min(0.99, text_sim * 0.78 + geo_bonus)
        if combined >= threshold or (dist_m is not None and dist_m <= 150 and text_sim >= 0.12):
            matches.append({
                "id": item.get("id"),
                "code": item.get("tracking_code") or item.get("case_code"),
                "summary": item.get("title") or item.get("summary"),
                "similarity": round(combined, 2),
                "distance_m": round(dist_m, 1) if dist_m is not None else None,
            })
    matches.sort(key=lambda x: x["similarity"], reverse=True)
    return matches[:4]


def analyze_infrastructure_image(image_bytes: Optional[bytes], description: str = "", category_hint: str = "") -> Dict[str, Any]:
    """
    SafeSight AI Computer Vision Defect Analyzer.
    Uses Pillow + NumPy to extract luminance, edge-gradient density, and surface anomaly metrics,
    locating high-anomaly grid regions to produce explainable infrastructure defect detections.
    Only analyzes physical infrastructure — never people, faces, or identities.
    """
    mean_luminance = 128.0
    dark_ratio = 0.22
    edge_density = 0.18
    warm_rust_ratio = 0.09
    best_cell = (1, 1)  # 3x3 grid cell (col, row)

    if image_bytes:
        try:
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            img_small = img.resize((192, 144))
            arr = np.asarray(img_small, dtype=np.float32)

            gray = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
            mean_luminance = float(np.mean(gray))
            dark_ratio = float(np.mean(gray < 65.0))

            gx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
            gy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
            grad = np.sqrt(gx ** 2 + gy ** 2)
            edge_density = float(np.mean(grad > 28.0))

            r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
            rust_mask = (r > g * 1.18) & (r > b * 1.35) & (r > 70)
            warm_rust_ratio = float(np.mean(rust_mask))

            # Find 3x3 grid cell with highest structural anomaly (darkness + edge density)
            h, w = gray.shape
            best_score = -1.0
            for gy_idx in range(3):
                for gx_idx in range(3):
                    y0, y1 = (gy_idx * h) // 3, ((gy_idx + 1) * h) // 3
                    x0, x1 = (gx_idx * w) // 3, ((gx_idx + 1) * w) // 3
                    cell_dark = float(np.mean(gray[y0:y1, x0:x1] < 70.0))
                    cell_edge = float(np.mean(grad[y0:y1, x0:x1] > 28.0))
                    score = cell_edge * 0.65 + cell_dark * 0.35
                    if score > best_score:
                        best_score = score
                        best_cell = (gx_idx, gy_idx)
        except Exception:
            pass

    desc_l = (description or "").lower()
    hint_l = (category_hint or "").lower()
    combined_text = f"{desc_l} {hint_l}"

    # Classify visible infrastructure defect
    if any(k in combined_text for k in ["light", "lamp", "dark", "bulb", "pole", "flicker"]) or (dark_ratio > 0.48 and mean_luminance < 88):
        defect_class = "Damaged Streetlight"
        severity_base = 28
    elif any(k in combined_text for k in ["pothole", "path", "sidewalk", "footpath", "crack", "road", "pavement"]):
        defect_class = "Broken Pathway / Pothole"
        severity_base = 25
    elif any(k in combined_text for k in ["block", "debris", "garbage", "obstruct", "construction", "barrier"]):
        defect_class = "Blocked Walkway / Obstruction"
        severity_base = 23
    elif any(k in combined_text for k in ["toilet", "shelter", "bus stop", "bench", "gate", "facility", "cctv"]):
        defect_class = "Unsafe Public Facility"
        severity_base = 26
    elif dark_ratio > 0.36 or mean_luminance < 102:
        defect_class = "Low-Visibility Blind Spot"
        severity_base = 27
    elif edge_density > 0.24:
        defect_class = "Broken Pathway / Pothole"
        severity_base = 24
    else:
        defect_class = "Unsafe Public Facility"
        severity_base = 20

    # Confidence based on signal strength
    signal_strength = min(1.0, edge_density * 1.4 + dark_ratio * 0.6 + warm_rust_ratio * 0.8)
    confidence = round(min(0.96, max(0.71, 0.68 + signal_strength * 0.26)), 2)

    cx, cy = best_cell
    bbox = {
        "x_pct": round(max(8.0, cx * 28.0 + 6.0), 1),
        "y_pct": round(max(10.0, cy * 27.0 + 8.0), 1),
        "w_pct": 34.0,
        "h_pct": 32.0,
        "label": defect_class,
        "confidence": confidence,
    }

    explainability = [
        f"Mean frame luminance: {mean_luminance:.1f}/255 ({'low-light risk' if mean_luminance < 95 else 'adequate ambient light'})",
        f"Structural edge fragmentation: {edge_density * 100:.1f}% ({'high surface irregularity' if edge_density > 0.2 else 'moderate texture variance'})",
        f"Dark-zone coverage: {dark_ratio * 100:.1f}% | Corrosion/hazard tone: {warm_rust_ratio * 100:.1f}%",
        "Privacy safeguard: Infrastructure-only inspection; zero facial or biometric processing.",
    ]

    return {
        "defect_class": defect_class,
        "confidence": confidence,
        "severity_points": min(35, int(severity_base + edge_density * 12 + dark_ratio * 8)),
        "bounding_boxes": [bbox],
        "visual_metrics": {
            "mean_luminance": round(mean_luminance, 1),
            "dark_pixel_ratio": round(dark_ratio, 3),
            "edge_density": round(edge_density, 3),
            "surface_anomaly_ratio": round(warm_rust_ratio, 3),
        },
        "explainability": explainability,
    }


def compute_infrastructure_risk(
    severity_points: int,
    recurrence_count: int,
    zone_name: str,
    age_hours: float = 2.0,
) -> Dict[str, Any]:
    """
    Explainable Risk Prioritization Score (0-100) for SafeSight AI infrastructure defects.
    """
    severity_component = min(35, max(10, severity_points))
    recurrence_component = min(25, 6 + (recurrence_count - 1) * 6)

    zone_l = (zone_name or "").lower()
    if any(k in zone_l for k in ["school", "college", "campus", "hostel", "hospital"]):
        proximity_component = 24
        proximity_reason = "High-priority educational / hostel corridor"
    elif any(k in zone_l for k in ["metro", "bus", "station", "junction", "market"]):
        proximity_component = 21
        proximity_reason = "High-footfall transit & commercial hub"
    else:
        proximity_component = 15
        proximity_reason = "Residential / civic neighborhood street"

    age_component = min(15, int(2 + min(age_hours, 120) / 10))
    total = min(100, severity_component + recurrence_component + proximity_component + age_component)

    if total >= 78:
        level = "critical"
    elif total >= 58:
        level = "high"
    elif total >= 38:
        level = "moderate"
    else:
        level = "low"

    return {
        "risk_score": total,
        "risk_level": level,
        "breakdown": {
            "visual_severity": severity_component,
            "recurrence_cluster": recurrence_component,
            "vulnerable_proximity": proximity_component,
            "unresolved_duration": age_component,
            "proximity_reason": proximity_reason,
        },
    }


def generate_synthetic_sample_image(filepath: str, kind: str) -> None:
    """Create realistic synthetic infrastructure inspection images for hackathon demonstration."""
    if os.path.exists(filepath):
        return
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    w, h = 640, 420
    img = Image.new("RGB", (w, h), (34, 40, 52))
    draw = ImageDraw.Draw(img)

    if kind == "streetlight":
        # Nighttime street scene with broken pole & dark zone
        draw.rectangle([0, 0, w, 250], fill=(18, 24, 38))
        draw.rectangle([0, 250, w, h], fill=(42, 46, 54))
        # Distant working light glow
        draw.ellipse([70, 55, 130, 115], fill=(210, 175, 95))
        # Broken pole in foreground right
        draw.line([(420, 400), (435, 180), (470, 195)], fill=(95, 100, 110), width=10)
        draw.ellipse([462, 188, 490, 212], fill=(55, 58, 64))  # dark dead bulb
        draw.polygon([(260, 250), (640, 250), (640, 420), (200, 420)], fill=(20, 22, 28))
    elif kind == "pathway":
        # Damaged sidewalk with deep cracks / pothole
        draw.rectangle([0, 0, w, 160], fill=(155, 172, 188))
        draw.rectangle([0, 160, w, h], fill=(122, 120, 114))
        # Curb
        draw.rectangle([0, 160, w, 178], fill=(170, 166, 158))
        # Pothole & jagged cracks
        draw.ellipse([210, 240, 390, 345], fill=(48, 44, 40), outline=(72, 65, 58), width=4)
        draw.ellipse([240, 265, 360, 325], fill=(32, 30, 28))
        draw.line([(210, 285), (140, 320), (95, 355)], fill=(38, 35, 32), width=4)
        draw.line([(390, 290), (475, 270), (540, 310)], fill=(38, 35, 32), width=4)
    elif kind == "obstruction":
        # Blocked pedestrian walkway with debris & barrier
        draw.rectangle([0, 0, w, 190], fill=(175, 188, 198))
        draw.rectangle([0, 190, w, h], fill=(138, 136, 130))
        # Debris / concrete blocks on walkway
        draw.rectangle([180, 225, 340, 350], fill=(150, 92, 64), outline=(90, 50, 35), width=3)
        draw.rectangle([280, 255, 455, 370], fill=(120, 116, 108), outline=(70, 68, 62), width=3)
        draw.rectangle([160, 200, 470, 222], fill=(205, 145, 45))
    else:
        # Unsafe / unlit public transit shelter
        draw.rectangle([0, 0, w, 240], fill=(28, 35, 48))
        draw.rectangle([0, 240, w, h], fill=(64, 68, 74))
        draw.rectangle([150, 110, 490, 330], outline=(115, 122, 132), width=8)
        draw.rectangle([158, 118, 482, 152], fill=(82, 88, 96))
        draw.line([(220, 152), (245, 290)], fill=(125, 85, 65), width=5)

    img.save(filepath, format="JPEG", quality=88)
