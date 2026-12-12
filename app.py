# -*- coding: utf-8 -*-
"""트래블 글로브 & 호주 로드트립 보드 — backend.

All seed data lives in this file (or geo_seed.py beside it) so the mini-app keeps
working after it is shared with another person and no longer reads /workspace.
"""
import base64
import os
import sqlite3
import uuid
from datetime import datetime

from flask import Flask, jsonify, request, send_file, abort

app = Flask(__name__)

DATA_DIR = os.environ.get("DATA_DIR") or os.getcwd()
DB_PATH = os.path.join(DATA_DIR, "travel_globe.db")
PHOTO_DIR = os.path.join(DATA_DIR, "photos")

MAX_B64 = 190 * 1024  # request body ceiling is 192KB; keep base64 payload under it

# ---------------------------------------------------------------- geometry ----
COUNTRIES_GEO = {}
try:  # bundled .py travels with the mini-app version
    try:
        from geo_seed import COUNTRIES as _C  # type: ignore
        COUNTRIES_GEO = _C
    except Exception:
        import importlib.util

        _p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "geo_seed.py")
        _spec = importlib.util.spec_from_file_location("geo_seed", _p)
        _m = importlib.util.module_from_spec(_spec)
        _spec.loader.exec_module(_m)  # type: ignore
        COUNTRIES_GEO = _m.COUNTRIES
except Exception:
    COUNTRIES_GEO = {}

_BBOX = {}
for _iso, _c in COUNTRIES_GEO.items():
    lons = [p[0] for ring in _c["g"] for p in ring]
    lats = [p[1] for ring in _c["g"] for p in ring]
    if lons:
        _BBOX[_iso] = (min(lons), min(lats), max(lons), max(lats))


def _in_ring(lng, lat, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > lat) != (yj > lat):
            xint = (xj - xi) * (lat - yi) / (yj - yi + 0.0) + xi
            if lng < xint:
                inside = not inside
        j = i
    return inside


def country_of(lat, lng):
    """ISO A3 of the country whose outline contains the point, or None."""
    for iso, (x0, y0, x1, y1) in _BBOX.items():
        if lng < x0 or lng > x1 or lat < y0 or lat > y1:
            continue
        for ring in COUNTRIES_GEO[iso]["g"]:
            if _in_ring(lng, lat, ring):
                return iso
    return None


COUNTRY_KO = {iso: c["n"] for iso, c in COUNTRIES_GEO.items()}
COUNTRY_KO.setdefault("AUS", "호주")

# ------------------------------------------------------------------- seeds ----
DEPART_DATE = "2027-03-26"
RETURN_DATE = "2027-04-10"

DAYS_SEED = [
    ("2027-03-26", 0, "인천 출발 · 기내 1박", "인천 16:15 → 광저우 경유 → 멜버른 09:45", "운전 없음",
     "중국남방항공, 광저우 1시간 45분 경유. 기내에서 하룻밤, 다음 날 09:45 멜버른 도착."),
    ("2027-03-27", 1, "멜버른 도착 · 시내 1박", "인천 → 멜버른 (광저우 경유)", "운전 없음",
     "09:45 멜버른 도착. 부활절 연휴(3/26~29)라 일부 상점 휴무 가능. 시내 무료 트램 구간으로 이동."),
    ("2027-03-28", 2, "캠핑카 픽업 → 올버리·비치워스 1박", "멜버른 → 올버리", "326km · 3시간 30분",
     "오전 캠핑카 픽업, 마트에서 3일치 식료품 장보기. 비치워스는 옛 금광 마을, 꿀·빵집 유명."),
    ("2027-03-29", 3, "올버리 → 캔버라 1박", "올버리 → 캔버라", "339km · 3시간 40분",
     "전쟁기념관 라스트 포스트(16:55), 신·구 국회의사당, 마운트 에인슬리 전망대."),
    ("2027-03-30", 4, "캔버라 → 시드니 (2박)", "캔버라 → 시드니", "287km · 3시간 10분",
     "시드니 도심 지하주차장 높이 2.1m 제한 → 외곽 홀리데이 파크에 세우고 페리·트레인 이용."),
    ("2027-03-31", 5, "시드니 시내", "시드니", "운전 없음",
     "오페라하우스·하버브리지·록스·달링하버. 대중교통(오팔) 하루권."),
    ("2027-04-01", 6, "시드니 시내 (대중교통)", "시드니", "운전 없음",
     "본다이 비치 산책 또는 블루마운틴 당일치기(기차). 저녁엔 마켓푸드."),
    ("2027-04-02", 7, "시드니 → 포트 스티븐스 1박", "시드니 → 포트 스티븐스", "183km · 2시간",
     "스톡턴 비치·넬슨 베이. 모래언덕(스톡턴 샌드 듄) 액티비티, 돌고래 크루즈."),
    ("2027-04-03", 8, "포트 스티븐스 → 코프스 하버 1박", "포트 스티븐스 → 코프스 하버", "360km · 3시간 45분 (최장)",
     "이번 여행 최장 이동 구간. 일찍 출발하고 중간에 맥쿼리 항구에서 점심."),
    ("2027-04-04", 9, "코프스 하버 → 바이런 베이 1박", "코프스 하버 → 바이런 베이", "233km · 2시간 30분",
     "코프스 하버 등대(마리나 파크→몰)! 바이런 등대 산책로, 일몰 명소."),
    ("2027-04-05", 10, "바이런 베이 → 골드코스트 → 브리즈번", "바이런 베이 → 브리즈번", "164km · 1시간 50분",
     "골드코스트 서퍼스 파라다이스 들렀다 브리즈번 캠핑장 도착. 캠핑카 반납 전 마지막 밤들."),
    ("2027-04-06", 11, "브리즈번·골드코스트 주변 (여유 1일)", "브리즈번", "짧은 이동",
     "여유 일정 1일차. 아래 '여유 일정'에서 고른 안에 따라 움직임."),
    ("2027-04-07", 12, "브리즈번·골드코스트 주변 (여유 2일)", "브리즈번", "짧은 이동",
     "여유 일정 2일차. 사우스뱅크·론파인 야시장, 또는 테마파크."),
    ("2027-04-08", 13, "브리즈번·골드코스트 주변 (여유 3일)", "브리즈번", "짧은 이동",
     "여유 일정 3일차. 무리하지 말고 캠핑카 정리·짐 싸기."),
    ("2027-04-09", 14, "캠핑카 반납 · 브리즈번 시내 1박", "브리즈번", "운전 없음",
     "오전 캠핑카 반납(연료 만땅·클리닝). 오후 브리즈번 시내 호텔 체크인."),
    ("2027-04-10", 15, "11:10 브리즈번 → 20:00 인천", "브리즈번 → 인천 (젯스타 직항)", "운전 없음",
     "07:30 공항 이동. 20kg 위탁수하물 온라인 사전 결제분 확인."),
]

BUDGET_SEED = [
    ("flight", "항공권 (20kg 포함)", 1671427, 1853000, 1850000,
     "추천 조합: 중국남방 3/26 인→멜버른 + 젯스타 4/10 브리즈번→인. 기본 ₩1,671,427 + 젯스타 20kg 2인 16~20만"),
    ("campervan", "캠핑카 12박 (편도비·완전자차)", 2400000, 2900000, 2650000,
     "3/28 멜버른 픽업 → 4/9 브리즈번 반납. 하이탑(Britz HiTop·Apollo Hitop) 기준"),
    ("fuel", "기름값 (약 2,000km)", 500000, 550000, 525000, "디젤 기준, 연료비 회수 정책 확인"),
    ("camp", "오토캠핑장 12박 (전기사이트)", 650000, 750000, 700000,
     "부활절 연휴(3/26~29) 구간은 미리 예약"),
    ("food", "식비 14일 (마트 취사+외식)", 1300000, 1500000, 1400000, "2인 기준, 하루 9~10만 원"),
    ("hotel", "시내 호텔 2박 (멜버른·브리즈번)", 380000, 420000, 400000, "1박 19~21만 원"),
    ("etc", "기타 (통행료·교통·관광)", 400000, 600000, 500000, "오팔카드, 페리, 입장료, 주차"),
]

CHECKLIST_SEED = [
    ("idp", "국제운전면허증 발급", "서류", 0, "한국 보통면허 + IDP. 출국 전 운전면허시험장에서 발급"),
    ("eta", "호주 ETA 비자 신청", "서류", 0, "앱(ETA)·온라인(601)으로 신청, 보통 수일 소요"),
    ("passport", "여권 유효기간 6개월 이상 확인", "서류", 0, "2인 모두 확인"),
    ("flight_book", "항공권 예약 (중국남방 + 젯스타)", "예약", 0, "₩1,671,427 기본 운임, 가격 변동 있음"),
    ("baggage", "젯스타 20kg 위탁수하물 온라인 추가", "예약", 0, "공항 현장 결제는 1인 AUD 170"),
    ("camper_book", "캠핑카 예약 (3/28 픽업 → 4/9 반납)", "예약", 0, "하이탑 등급, 편도 반납비 포함 견적"),
    ("camp_easter", "부활절 연휴(3/26~29) 캠핑장 사전 예약", "예약", 0, "올버리·캔버라 구간"),
    ("sydney_park", "시드니 외곽 홀리데이파크 예약", "예약", 0, "도심 지하주차장 2.1m 제한 회피"),
    ("hotel_book", "멜버른·브리즈번 시내 호텔 2박 예약", "예약", 0, "첫날·마지막날"),
    ("insurance", "여행자 보험 가입", "서류", 0, "캠핑카 운전·액티비티 특약 확인"),
    ("adapter", "호주 변환 어댑터 (I타입)", "장비", 0, "220~240V, 3핀"),
    ("sim", "유심·eSIM (텔스트라/옵터스)", "장비", 0, "시골 구간은 텔스트라가 넓음"),
    ("power", "차량용 충전기·보조배터리", "장비", 0, "캠핑카 12V 충전"),
    ("meds", "상비약·모기 기피제·선크림", "건강", 0, "호주 자외선 강함, SPF50+"),
    ("cook", "캠핑 취사도구·첫 식료품 장보기", "장비", 0, "멜버른 픽업 직후 마트(알디·콜스)"),
    ("cash", "해외수수료 없는 카드·소액 현금", "서류", 0, "캠핑장은 카드 결제 위주"),
]

SETTINGS_SEED = {
    "campervan_class": "hitop",
    "free_plan": "brisbane",
    "aud_rate": "870",
    "spouse_name": "",
}

# ------------------------------------------------------------------ sqlite ----
def db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=8000")
    return conn


def init_db():
    os.makedirs(PHOTO_DIR, exist_ok=True)
    conn = db()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS countries (
              iso_a3 TEXT PRIMARY KEY,
              status TEXT NOT NULL,
              unlocked_at TEXT,
              cover_photo_id TEXT
            );
            CREATE TABLE IF NOT EXISTS days (
              day_date TEXT PRIMARY KEY,
              day_no INTEGER,
              title TEXT,
              route TEXT,
              drive TEXT,
              note TEXT DEFAULT '',
              status TEXT DEFAULT 'planned',
              updated_by TEXT
            );
            CREATE TABLE IF NOT EXISTS budget (
              id TEXT PRIMARY KEY,
              label TEXT,
              amount_min INTEGER,
              amount_max INTEGER,
              amount INTEGER,
              note TEXT DEFAULT '',
              updated_by TEXT
            );
            CREATE TABLE IF NOT EXISTS checklist (
              id TEXT PRIMARY KEY,
              label TEXT,
              category TEXT,
              hint TEXT DEFAULT '',
              checked INTEGER DEFAULT 0,
              updated_by TEXT
            );
            CREATE TABLE IF NOT EXISTS settings (
              key TEXT PRIMARY KEY,
              value TEXT,
              updated_by TEXT
            );
            CREATE TABLE IF NOT EXISTS photos (
              id TEXT PRIMARY KEY,
              country_iso TEXT,
              day_date TEXT,
              lat REAL,
              lng REAL,
              place_name TEXT,
              caption TEXT DEFAULT '',
              taken_at TEXT,
              uploaded_by TEXT,
              uploader_label TEXT,
              created_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_photos_created ON photos(created_at);
            """
        )
        conn.executemany(
            "INSERT OR IGNORE INTO days(day_date, day_no, title, route, drive, note, status) VALUES (?,?,?,?,?,?, 'planned')",
            DAYS_SEED,
        )
        conn.executemany(
            "INSERT OR IGNORE INTO budget(id, label, amount_min, amount_max, amount, note) VALUES (?,?,?,?,?,?)",
            BUDGET_SEED,
        )
        conn.executemany(
            "INSERT OR IGNORE INTO checklist(id, label, category, hint, checked) VALUES (?,?,?,?,?)",
            [(c[0], c[1], c[2], c[4], c[3]) for c in CHECKLIST_SEED],
        )
        conn.executemany(
            "INSERT OR IGNORE INTO settings(key, value) VALUES (?,?)",
            list(SETTINGS_SEED.items()),
        )
        if conn.execute("SELECT COUNT(*) FROM countries WHERE iso_a3='AUS'").fetchone()[0] == 0:
            conn.execute(
                "INSERT OR IGNORE INTO countries(iso_a3, status) VALUES ('AUS','planned')"
            )
        conn.commit()
    finally:
        conn.close()


# ------------------------------------------------------------------ helpers ---
def who():
    uid = request.headers.get("X-User") or "local"
    role = request.headers.get("X-User-Role") or "owner"
    return uid, role


def label_for(role):
    return "아내" if role == "member" else "남편"


def photo_meta(row):
    return {
        "id": row["id"],
        "country": row["country_iso"],
        "country_name": COUNTRY_KO.get(row["country_iso"] or "", row["country_iso"] or ""),
        "day": row["day_date"],
        "lat": row["lat"],
        "lng": row["lng"],
        "place": row["place_name"] or "",
        "caption": row["caption"] or "",
        "taken_at": row["taken_at"] or "",
        "by": row["uploader_label"] or "남편",
        "created_at": row["created_at"] or "",
    }


def state_payload(conn):
    countries = {}
    for r in conn.execute("SELECT * FROM countries"):
        countries[r["iso_a3"]] = {
            "status": r["status"],
            "unlocked_at": r["unlocked_at"] or "",
            "cover": r["cover_photo_id"] or "",
            "count": 0,
        }
    photos = [
        photo_meta(r)
        for r in conn.execute("SELECT * FROM photos ORDER BY created_at DESC, id DESC LIMIT 120")
    ]
    for p in photos:
        c = countries.get(p["country"])
        if c:
            c["count"] = c["count"] + 1
    counts = {
        r["country_iso"]: r["n"]
        for r in conn.execute(
            "SELECT country_iso, COUNT(*) AS n FROM photos GROUP BY country_iso"
        )
    }
    for iso, n in counts.items():
        countries.setdefault(iso, {"status": "unlocked", "unlocked_at": "", "cover": "", "count": 0})
        countries[iso]["count"] = n
    days = [
        {
            "date": r["day_date"],
            "day": r["day_no"],
            "title": r["title"],
            "route": r["route"],
            "drive": r["drive"],
            "note": r["note"] or "",
            "status": r["status"],
            "by": r["updated_by"] or "",
        }
        for r in conn.execute("SELECT * FROM days ORDER BY day_date")
    ]
    budget = [
        {
            "id": r["id"],
            "label": r["label"],
            "min": r["amount_min"],
            "max": r["amount_max"],
            "amount": r["amount"],
            "note": r["note"] or "",
        }
        for r in conn.execute("SELECT rowid, * FROM budget ORDER BY rowid")
    ]
    checklist = [
        {
            "id": r["id"],
            "label": r["label"],
            "cat": r["category"],
            "hint": r["hint"] or "",
            "checked": r["checked"],
        }
        for r in conn.execute("SELECT rowid, * FROM checklist ORDER BY rowid")
    ]
    settings = {r["key"]: r["value"] for r in conn.execute("SELECT * FROM settings")}
    total = conn.execute("SELECT COUNT(*) FROM photos").fetchone()[0]
    return {
        "trip": {
            "code": "AUS",
            "name": "호주",
            "from": DEPART_DATE,
            "to": RETURN_DATE,
            "nights": 14,
            "days": 15,
            "travelers": 2,
        },
        "countries": countries,
        "photos": photos,
        "photo_count": total,
        "days": days,
        "budget": {"currency": "KRW", "items": budget},
        "checklist": checklist,
        "settings": settings,
    }


# ------------------------------------------------------------------- routes ---
@app.get("/api/load")
def api_load():
    init_db()
    conn = db()
    try:
        return jsonify(state_payload(conn))
    finally:
        conn.close()


@app.get("/api/feed")
def api_feed():
    return api_load()


@app.post("/api/photos")
def api_post_photo():
    init_db()
    uid, role = who()
    b64 = None
    thumb = None
    lat = lng = None
    caption = place = taken_at = country = day_date = ""

    if request.files:
        f = request.files.get("file")
        if f is None:
            abort(400)
        raw = f.read()
        b64 = base64.b64encode(raw).decode()
        form = request.form
        lat = form.get("lat")
        lng = form.get("lng")
        caption = form.get("caption", "")
        place = form.get("location_name", "") or form.get("place_name", "")
        taken_at = form.get("taken_at", "")
        country = form.get("country_code", "")
        day_date = form.get("day_date", "")
    else:
        j = request.get_json(silent=True) or {}
        b64 = j.get("image_base64") or j.get("image") or ""
        thumb = j.get("thumb_base64") or ""
        lat = j.get("lat")
        lng = j.get("lng")
        caption = j.get("caption", "") or ""
        place = j.get("location_name", "") or j.get("place_name", "") or ""
        taken_at = j.get("taken_at", "") or ""
        country = j.get("country_code", "") or ""
        day_date = j.get("day_date", "") or ""

    if not b64:
        return jsonify(error="image_base64 is required"), 400
    if len(b64) > MAX_B64:
        return jsonify(error="image too large"), 413
    if "," in b64[:80] and b64.lstrip().startswith("data:"):
        b64 = b64.split(",", 1)[1]
    try:
        raw = base64.b64decode(b64, validate=False)
    except Exception:
        return jsonify(error="bad base64"), 400
    if not raw[:2] == b"\xff\xd8":
        return jsonify(error="jpeg only"), 415
    if len(raw) > 150 * 1024:
        return jsonify(error="image too large"), 413

    try:
        lat = float(lat) if lat not in (None, "") else None
        lng = float(lng) if lng not in (None, "") else None
    except Exception:
        lat = lng = None

    if not country:
        if lat is not None and lng is not None:
            country = country_of(lat, lng)
    country = (country or "").upper()[:3] or None

    if not day_date and taken_at:
        d = str(taken_at)[:10]
        if DEPART_DATE <= d <= RETURN_DATE:
            day_date = d
    if day_date and not (DEPART_DATE <= day_date <= RETURN_DATE):
        day_date = ""

    pid = uuid.uuid4().hex[:12]
    os.makedirs(PHOTO_DIR, exist_ok=True)
    with open(os.path.join(PHOTO_DIR, pid + ".jpg"), "wb") as fh:
        fh.write(raw)
    if thumb:
        try:
            t = thumb.split(",", 1)[1] if thumb.startswith("data:") else thumb
            traw = base64.b64decode(t, validate=False)
            if traw[:2] == b"\xff\xd8" and len(traw) < 60 * 1024:
                with open(os.path.join(PHOTO_DIR, pid + "_t.jpg"), "wb") as fh:
                    fh.write(traw)
        except Exception:
            pass

    now = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    conn = db()
    try:
        conn.execute(
            "INSERT INTO photos(id, country_iso, day_date, lat, lng, place_name, caption, taken_at, uploaded_by, uploader_label, created_at)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (pid, country, day_date or None, lat, lng, place, caption, taken_at, uid, label_for(role), now),
        )
        if country:
            row = conn.execute("SELECT * FROM countries WHERE iso_a3=?", (country,)).fetchone()
            if row is None:
                conn.execute(
                    "INSERT INTO countries(iso_a3, status, unlocked_at, cover_photo_id) VALUES (?,?,?,?)",
                    (country, "unlocked", now, pid),
                )
            elif row["status"] != "unlocked":
                conn.execute(
                    "UPDATE countries SET status='unlocked', unlocked_at=?, cover_photo_id=? WHERE iso_a3=?",
                    (now, pid, country),
                )
            elif not row["cover_photo_id"]:
                conn.execute("UPDATE countries SET cover_photo_id=? WHERE iso_a3=?", (pid, country))
        conn.commit()
        row = conn.execute("SELECT * FROM photos WHERE id=?", (pid,)).fetchone()
        return jsonify(photo=photo_meta(row), unlocked=country or "", state=state_payload(conn))
    finally:
        conn.close()


@app.get("/api/photos/<pid>")
def api_get_photo(pid):
    if not pid.replace("-", "").isalnum():
        abort(400)
    path = os.path.join(PHOTO_DIR, pid + ("_t.jpg" if request.args.get("t") else ".jpg"))
    if not os.path.exists(path):
        path = os.path.join(PHOTO_DIR, pid + ".jpg")
    if not os.path.exists(path):
        abort(404)
    return send_file(path, mimetype="image/jpeg", max_age=31536000)


@app.delete("/api/photos/<pid>")
def api_del_photo(pid):
    init_db()
    conn = db()
    try:
        row = conn.execute("SELECT * FROM photos WHERE id=?", (pid,)).fetchone()
        if row is None:
            return jsonify(error="not found"), 404
        conn.execute("DELETE FROM photos WHERE id=?", (pid,))
        iso = row["country_iso"]
        if iso:
            left = conn.execute("SELECT COUNT(*) FROM photos WHERE country_iso=?", (iso,)).fetchone()[0]
            if left == 0 and iso != "AUS":
                conn.execute("UPDATE countries SET status='locked', unlocked_at=NULL, cover_photo_id=NULL WHERE iso_a3=?", (iso,))
            elif iso == "AUS":
                conn.execute("UPDATE countries SET status='planned', unlocked_at=NULL, cover_photo_id=NULL WHERE iso_a3='AUS'", ())
            else:
                nxt = conn.execute("SELECT id FROM photos WHERE country_iso=? ORDER BY created_at DESC LIMIT 1", (iso,)).fetchone()
                conn.execute("UPDATE countries SET cover_photo_id=? WHERE iso_a3=?", (nxt["id"] if nxt else "", iso))
        conn.commit()
        for suffix in (".jpg", "_t.jpg"):
            p = os.path.join(PHOTO_DIR, pid + suffix)
            try:
                os.remove(p)
            except OSError:
                pass
        return jsonify(ok=True, state=state_payload(conn))
    finally:
        conn.close()


@app.patch("/api/days/<date>")
def api_patch_day(date):
    init_db()
    uid, _role = who()
    j = request.get_json(silent=True) or {}
    conn = db()
    try:
        row = conn.execute("SELECT * FROM days WHERE day_date=?", (date,)).fetchone()
        if row is None:
            return jsonify(error="unknown date"), 404
        note = j.get("note", row["note"])
        status = j.get("status", row["status"])
        if status not in ("planned", "booked", "done"):
            return jsonify(error="bad status"), 400
        conn.execute(
            "UPDATE days SET note=?, status=?, updated_by=? WHERE day_date=?",
            (note or "", status, uid, date),
        )
        conn.commit()
        return jsonify(day={"date": date, "note": note or "", "status": status, "by": uid})
    finally:
        conn.close()


@app.patch("/api/settings")
def api_patch_settings():
    init_db()
    uid, _role = who()
    j = request.get_json(silent=True) or {}
    items = j.get("settings") if isinstance(j.get("settings"), dict) else j
    conn = db()
    try:
        for k, v in items.items():
            if k in ("settings", "key", "value"):
                continue
            if not isinstance(v, (str, int, float)):
                continue
            conn.execute(
                "INSERT INTO settings(key, value, updated_by) VALUES (?,?,?)"
                " ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by",
                (str(k), str(v), uid),
            )
        conn.commit()
        return jsonify(settings={r["key"]: r["value"] for r in conn.execute("SELECT * FROM settings")})
    finally:
        conn.close()


def _patch_budget(item_id):
    init_db()
    uid, _role = who()
    j = request.get_json(silent=True) or {}
    try:
        amount = int(j.get("amount"))
    except Exception:
        return jsonify(error="amount required"), 400
    if amount < 0 or amount > 100000000:
        return jsonify(error="amount out of range"), 400
    conn = db()
    try:
        row = conn.execute("SELECT * FROM budget WHERE id=?", (item_id,)).fetchone()
        if row is None:
            return jsonify(error="unknown item"), 404
        conn.execute("UPDATE budget SET amount=?, updated_by=? WHERE id=?", (amount, uid, item_id))
        conn.commit()
        total = conn.execute("SELECT SUM(amount) FROM budget").fetchone()[0] or 0
        return jsonify(item={"id": item_id, "amount": amount}, total=total)
    finally:
        conn.close()


@app.patch("/api/budget")
def api_patch_budget():
    j = request.get_json(silent=True) or {}
    return _patch_budget(str(j.get("id", "")))


@app.patch("/api/budget/<item_id>")
def api_patch_budget_item(item_id):
    return _patch_budget(item_id)


def _patch_check(item_id):
    init_db()
    uid, _role = who()
    j = request.get_json(silent=True) or {}
    checked = 1 if j.get("checked") in (1, True, "1", "true", "yes") else 0
    conn = db()
    try:
        row = conn.execute("SELECT * FROM checklist WHERE id=?", (item_id,)).fetchone()
        if row is None:
            return jsonify(error="unknown item"), 404
        conn.execute("UPDATE checklist SET checked=?, updated_by=? WHERE id=?", (checked, uid, item_id))
        conn.commit()
        done = conn.execute("SELECT COUNT(*) FROM checklist WHERE checked=1").fetchone()[0]
        return jsonify(item={"id": item_id, "checked": checked}, done=done)
    finally:
        conn.close()


@app.patch("/api/checklist")
def api_patch_checklist():
    j = request.get_json(silent=True) or {}
    return _patch_check(str(j.get("id", "")))


@app.patch("/api/checklist/<item_id>")
def api_patch_checklist_item(item_id):
    return _patch_check(item_id)


@app.post("/api/countries/unlock")
def api_unlock_country():
    init_db()
    uid, _role = who()
    j = request.get_json(silent=True) or {}
    iso = (j.get("iso") or j.get("country_code") or "").upper()[:3]
    if not iso:
        return jsonify(error="iso required"), 400
    now = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    conn = db()
    try:
        conn.execute(
            "INSERT INTO countries(iso_a3, status, unlocked_at) VALUES (?, 'unlocked', ?)"
            " ON CONFLICT(iso_a3) DO UPDATE SET status='unlocked', unlocked_at=excluded.unlocked_at",
            (iso, now),
        )
        conn.commit()
        return jsonify(country={"iso": iso, "status": "unlocked", "name": COUNTRY_KO.get(iso, iso)})
    finally:
        conn.close()


@app.get("/api/health")
def api_health():
    return jsonify(ok=True, countries=len(COUNTRIES_GEO), data_dir=DATA_DIR)
