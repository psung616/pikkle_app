'use strict';

/* =====================================================================
   트래블 글로브 · Neon Postgres 백엔드 (Vercel Node 서버리스 함수)
   ---------------------------------------------------------------------
   · GET    /api/feed, /api/load        → { ok, mode:'neon', state, ...상태 }
   · GET    /api/photos/:id             → JPEG 바이너리 (?t=1 이면 썸네일)
   · POST   /api/photos                 → 사진 추가 + 나라 해금 계산
   · PATCH  /api/photos/:id             → 사진 핀 위치(위도·경도·장소) 수정
   · DELETE /api/photos/:id             → 사진 삭제 + 나라 잠금 계산
   · PATCH  /api/trip, /api/settings, /api/route, /api/days, /api/budget[/:id],
            /api/days/:id, /api/checklist[/:id]
            (PUT /api/days 도 같은 처리 — 일정 배열 전체를 통째로 저장)
   · POST   /api/checklist, /api/countries/unlock
   · POST   /api/reset                  → 루트·일정·예산·준비물·여행기간을 seed 기본 세트로 초기화(사진 유지)
   · GET    /api/health

   DATABASE_URL(또는 POSTGRES_URL)이 없으면 모든 요청에 503
   { ok:false, error:'no_database_url' } 을 돌려주고, 프론트엔드는
   localStorage 모드로 조용히 내려갑니다. 첫 요청에서 표를 만들고
   tg_state('main') 가 비어 있으면 seed-data.js 로 자동 시드합니다.
   상태 갱신은 version 낙관적 잠금으로 처리해 두 휴대폰이 동시에
   저장해도 한쪽이 덮어쓰지 않습니다.
   ===================================================================== */

const API_VERSION = 'neon-2026-12-18';
const STATE_ID = 'main';
const PHOTO_LIMIT = 120;                    /* 피드에 싣는 최근 사진 수 (Flask 백엔드와 동일) */
const MAX_PHOTO_B64 = 320 * 1024;           /* base64 문자열 길이 상한 */
const MAX_PHOTO_BYTES = 200 * 1024;         /* 실제 JPEG 바이트 상한 */
const MAX_THUMB_BYTES = 80 * 1024;
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const MUTATE_TRIES = 5;

const COUNTRY_KO = {
  AUS: '호주', KOR: '대한민국', JPN: '일본', CHN: '중국', USA: '미국', GBR: '영국',
  NZL: '뉴질랜드', FRA: '프랑스', DEU: '독일', ITA: '이탈리아', ESP: '스페인',
  CAN: '캐나다', THA: '태국', VNM: '베트남', PHL: '필리핀', IDN: '인도네시아',
  SGP: '싱가포르', MYS: '말레이시아', TWN: '대만', PRK: '조선민주주의인민공화국',
  MNG: '몽골', GUM: '괌', FJI: '피지'
};

/* ------------------------------------------------------------------ seed */

function seedState() {
  const base = require('../seed-data.js');
  return normalize(JSON.parse(JSON.stringify(base)));
}

function normalize(st) {
  const s = (st && typeof st === 'object' && !Array.isArray(st)) ? st : {};
  if (!s.trip || typeof s.trip !== 'object') s.trip = {};
  s.days = sanitizeDays(s.days);
  if (!Array.isArray(s.checklist)) s.checklist = [];
  if (!s.budget || typeof s.budget !== 'object') s.budget = { currency: 'KRW', items: [] };
  if (!Array.isArray(s.budget.items)) s.budget.items = [];
  if (!s.settings || typeof s.settings !== 'object') s.settings = {};
  if (!s.countries || typeof s.countries !== 'object') s.countries = {};
  if (!Array.isArray(s.photos)) s.photos = [];
  if (typeof s.photo_count !== 'number' || !isFinite(s.photo_count)) s.photo_count = 0;
  if (Array.isArray(s.routeStops)) {
    const rs = sanitizeRoute(s.routeStops);
    if (rs && rs.length >= 2) s.routeStops = rs;
    else delete s.routeStops;
  } else if (s.routeStops !== undefined) {
    delete s.routeStops;
  }
  return s;
}

/* 사용자가 직접 편집한 루트(도시·경유지 목록). null/undefined는 기본 루트(초기화) */
function sanitizeRoute(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return null;
  const out = [], seen = {};
  for (let i = 0; i < raw.length && out.length < 60; i++) {
    const r = raw[i];
    if (!r || typeof r !== 'object') continue;
    const name = String(r.name == null ? '' : r.name).trim().slice(0, 40);
    if (!name || r.lat === '' || r.lat == null || r.lng === '' || r.lng == null) continue;
    const lat = Number(r.lat), lng = Number(r.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const nightsN = parseInt(r.nights, 10);
    const nights = isFinite(nightsN) ? Math.max(0, Math.min(60, nightsN)) : 0;
    let id = String(r.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    if (!id || seen[id]) id = 'st' + (out.length + 1) + Math.random().toString(36).slice(2, 6);
    while (seen[id]) id += 'x';
    seen[id] = 1;
    let day = null;
    if (r.day != null && r.day !== '' && isFinite(Number(r.day))) {
      day = Math.max(0, Math.min(60, parseInt(r.day, 10)));
    }
    out.push({
      id: id,
      name: name,
      sub: String(r.sub == null ? '' : r.sub).slice(0, 80),
      nights: nights,
      memo: String(r.memo == null ? '' : r.memo).slice(0, 80),
      lat: Math.round(lat * 1e6) / 1e6,
      lng: Math.round(lng * 1e6) / 1e6,
      day: day,
      preset: String(r.preset == null ? '' : r.preset).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24)
    });
  }
  return out;
}

/* 사용자가 직접 편집하는 전체 일정(S.days). 추가·삭제·순서 변경·수정을 통째로 저장한다.
   id 가 없으면 날짜로 채우고, 일차(day) 번호는 배열 순서를 따라 자동으로 다시 매긴다.
   맨 앞 항목이 출국(day 0)이면 0,1,2… 그대로, 아니면 1부터 1,2,3… */
function sanitizeDays(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = {};
  for (let i = 0; i < raw.length && out.length < 100; i++) {
    const r = raw[i];
    if (!r || typeof r !== 'object') continue;
    const date = String(r.date == null ? '' : r.date).trim().slice(0, 10);
    if (!isDateStr(date)) continue;
    let id = String(r.id == null ? '' : r.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    if (!id || seen[id]) id = date;
    if (seen[id]) {
      let k = 2;
      while (seen[id + '-' + k]) k++;
      id = id + '-' + k;
    }
    seen[id] = 1;
    let status = String(r.status || 'planned');
    if (['planned', 'booked', 'done'].indexOf(status) < 0) status = 'planned';
    const dayN = parseInt(r.day, 10);
    out.push({
      id: id,
      date: date,
      day: isFinite(dayN) ? Math.max(0, Math.min(365, dayN)) : null,
      title: String(r.title == null ? '' : r.title).trim().slice(0, 120) || '새 일정',
      route: String(r.route == null ? '' : r.route).trim().slice(0, 120),
      drive: String(r.drive == null ? '' : r.drive).trim().slice(0, 60),
      note: String(r.note == null ? '' : r.note).slice(0, 2000),
      status: status,
      by: String(r.by == null ? '' : r.by).slice(0, 20)
    });
  }
  const depart = out.length > 0 && out[0].day === 0;
  for (let j = 0; j < out.length; j++) out[j].day = depart ? j : j + 1;
  return out;
}

/* -------------------------------------------------------------- postgres */

function dbUrl() {
  const env = process.env || {};
  const keys = [
    'DATABASE_URL', 'POSTGRES_URL', 'DATABASE_URL_UNPOOLED',
    'POSTGRES_URL_NON_POOLING', 'NEON_DATABASE_URL', 'POSTGRES_PRISMA_URL'
  ];
  for (let i = 0; i < keys.length; i++) {
    const v = env[keys[i]];
    if (v && String(v).trim()) return String(v).trim();
  }
  return '';
}

let client = null, clientKey = '';

/* Neon HTTP 드라이버. 패키지를 못 불러오면 같은 query(text, params) 모양의
   fetch 클라이언트로 대신합니다 (Neon SQL over HTTP). */
function db() {
  const url = dbUrl();
  if (!url) return null;
  if (client && clientKey === url) return client;
  clientKey = url;
  client = createClient(url);
  return client;
}

function createClient(url) {
  try {
    const mod = require('@neondatabase/serverless');
    const sql = mod.neon(url);
    return {
      query: function (text, params) {
        return Promise.resolve(sql.query(text, params || []));
      },
      transaction: function (list) {
        return sql.transaction(list);
      },
      raw: sql
    };
  } catch (err) {
    return httpClient(url);
  }
}

function httpClient(url) {
  let host = '';
  try {
    const u = new URL(url);
    host = String(u.host || '').replace(/^[^.]+\./, 'api.');
  } catch (e) {
    host = '';
  }
  const endpoint = 'https://' + host + '/sql';
  return {
    query: function (text, params) {
      return fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Neon-Connection-String': url
        },
        body: JSON.stringify({ query: text, params: params || [] })
      }).then(function (res) {
        return res.text().then(function (txt) {
          if (!res.ok) {
            const e = new Error(txt || ('HTTP ' + res.status));
            e.status = 500;
            e.code = 'database_error';
            throw e;
          }
          let data = null;
          try { data = txt ? JSON.parse(txt) : null; } catch (e2) { data = null; }
          if (!data) return [];
          if (data.rows) return data.rows;
          return Array.isArray(data) ? data : [];
        });
      });
    }
  };
}

/* ------------------------------------------------------------------ DDL */

const DDL = [
  'CREATE TABLE IF NOT EXISTS tg_state (' +
  '  id TEXT PRIMARY KEY,' +
  '  data JSONB NOT NULL,' +
  '  version INTEGER NOT NULL DEFAULT 1,' +
  '  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()' +
  ')',
  'CREATE TABLE IF NOT EXISTS tg_photos (' +
  '  id TEXT PRIMARY KEY,' +
  '  country_code TEXT,' +
  '  stop_id TEXT,' +
  '  day INTEGER,' +
  '  day_date TEXT,' +
  '  lat DOUBLE PRECISION,' +
  '  lng DOUBLE PRECISION,' +
  '  place TEXT,' +
  '  memo TEXT,' +
  '  taken_at TEXT,' +
  '  by_who TEXT,' +
  '  thumb_data TEXT,' +
  '  image_data TEXT NOT NULL,' +
  '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()' +
  ')',
  'CREATE INDEX IF NOT EXISTS tg_photos_created_idx ON tg_photos (created_at DESC)',
  'CREATE INDEX IF NOT EXISTS tg_photos_country_idx ON tg_photos (country_code)'
];

let schemaPromise = null;

function ensureSchema(dbh) {
  if (!schemaPromise) {
    schemaPromise = (async function () {
      for (let i = 0; i < DDL.length; i++) await dbh.query(DDL[i], []);
    })().catch(function (err) {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

function asStateObj(v) {
  if (typeof v === 'string') {
    try { return JSON.parse(v); } catch (e) { return {}; }
  }
  return v;
}

async function ensureState(dbh) {
  await ensureSchema(dbh);
  const rows = await dbh.query('SELECT data, version FROM tg_state WHERE id = $1', [STATE_ID]);
  if (rows && rows.length) {
    return { state: normalize(asStateObj(rows[0].data)), version: Number(rows[0].version) || 1 };
  }
  const seeded = seedState();
  const ins = await dbh.query(
    'INSERT INTO tg_state (id, data, version) VALUES ($1, $2::jsonb, 1) ' +
    'ON CONFLICT (id) DO NOTHING RETURNING data, version',
    [STATE_ID, JSON.stringify(seeded)]
  );
  if (ins && ins.length) {
    return { state: normalize(asStateObj(ins[0].data)), version: Number(ins[0].version) || 1 };
  }
  const again = await dbh.query('SELECT data, version FROM tg_state WHERE id = $1', [STATE_ID]);
  return { state: normalize(asStateObj(again[0].data)), version: Number(again[0].version) || 1 };
}

/* 상태를 읽어 fn(state) 로 고친 뒤 version 이 그대로일 때만 저장합니다.
   동시에 저장한 쪽이 있으면 다시 읽어 재시도하므로 덮어쓰기가 없습니다. */
async function mutate(fn) {
  const dbh = db();
  let lastErr = null;
  for (let attempt = 0; attempt < MUTATE_TRIES; attempt++) {
    const loaded = await ensureState(dbh);
    const st = loaded.state;
    const extra = (await fn(st)) || {};
    const saved = await dbh.query(
      'UPDATE tg_state SET data = $2::jsonb, version = version + 1, updated_at = NOW() ' +
      'WHERE id = $1 AND version = $3 RETURNING version',
      [STATE_ID, JSON.stringify(st), loaded.version]
    );
    if (saved && saved.length) {
      st.photos = [];
      return { state: st, extra: extra };
    }
    lastErr = httpError(409, 'state_conflict', '다른 기기에서 동시에 저장했어요. 잠시 뒤 다시 시도해 주세요.');
    await sleep(40 + attempt * 70);
  }
  throw lastErr;
}

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

/* ------------------------------------------------------------ state read */

function isoTime(v) {
  if (!v) return '';
  if (v instanceof Date) return v.toISOString().replace(/\.\d{3}Z$/, 'Z');
  return String(v);
}

function photoMeta(row) {
  const cc = row.country_code ? String(row.country_code) : '';
  return {
    id: row.id,
    country: cc,
    country_name: COUNTRY_KO[cc] || cc,
    day: row.day_date || '',
    day_no: row.day == null ? 0 : Number(row.day),
    lat: row.lat == null ? null : Number(row.lat),
    lng: row.lng == null ? null : Number(row.lng),
    place: row.place || '',
    caption: row.memo || '',
    taken_at: row.taken_at || '',
    by: row.by_who || '남편',
    created_at: isoTime(row.created_at),
    thumbDataUrl: row.thumb_data ? 'data:image/jpeg;base64,' + row.thumb_data : ''
  };
}

const PHOTO_COLS = 'id, country_code, stop_id, day, day_date, lat, lng, place, memo, taken_at, by_who, thumb_data, created_at';

async function listPhotos(dbh) {
  const rows = await dbh.query(
    'SELECT ' + PHOTO_COLS + ' FROM tg_photos ORDER BY created_at DESC, id DESC LIMIT $1',
    [PHOTO_LIMIT]
  );
  return (rows || []).map(photoMeta);
}

async function photoTotal(dbh) {
  const rows = await dbh.query('SELECT COUNT(*)::int AS n FROM tg_photos', []);
  if (!rows || !rows.length) return 0;
  const n = rows[0].n;
  return typeof n === 'number' ? n : parseInt(n, 10) || 0;
}

/* 나라 해금 상태: 저장된 값을 바탕으로 사진 수·커버를 지금 사진 목록에 맞춥니다 */
function mergeCountries(raw, photos) {
  const out = {};
  const src = (raw && typeof raw === 'object') ? raw : {};
  for (const iso in src) {
    const c = src[iso] || {};
    out[iso] = {
      status: c.status || 'planned',
      unlocked_at: c.unlocked_at || '',
      cover: c.cover || '',
      count: 0
    };
  }
  const byIso = {};
  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    if (!p.country) continue;
    if (!byIso[p.country]) byIso[p.country] = [];
    byIso[p.country].push(p);
  }
  for (const iso in byIso) {
    const list = byIso[iso];
    if (!out[iso]) out[iso] = { status: 'unlocked', unlocked_at: '', cover: '', count: 0 };
    out[iso].count = list.length;
    out[iso].status = 'unlocked';
    if (!out[iso].unlocked_at) out[iso].unlocked_at = list[list.length - 1].created_at || '';
    if (!out[iso].cover) out[iso].cover = list[0].id;
  }
  for (const iso in out) {
    if (!out[iso].cover) continue;
    let keep = false;
    for (let i = 0; i < photos.length; i++) {
      if (photos[i].id === out[iso].cover) { keep = true; break; }
    }
    if (!keep) {
      const repl = byIso[iso] && byIso[iso].length ? byIso[iso][0].id : '';
      if (repl) out[iso].cover = repl;
    }
  }
  return out;
}

async function loadPayload() {
  const dbh = db();
  const loaded = await ensureState(dbh);
  const st = loaded.state;
  const photos = await listPhotos(dbh);
  st.photos = photos;
  st.photo_count = await photoTotal(dbh);
  st.countries = mergeCountries(st.countries, photos);
  return st;
}

/* ------------------------------------------------------------- responses */

function feedBody(state, extra) {
  const out = Object.assign({}, state, extra || {});
  out.ok = true;
  out.mode = 'neon';
  out.state = state;
  return out;
}

function sendJson(res, status, body) {
  const txt = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Length', Buffer.byteLength(txt));
  res.end(txt);
}

function sendImage(res, b64) {
  const buf = Buffer.from(String(b64), 'base64');
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Content-Length', buf.length);
  res.end(buf);
}

function httpError(status, code, message) {
  const e = new Error(message || code);
  e.status = status;
  e.code = code;
  return e;
}

/* ---------------------------------------------------------------- request */

function queryParams(qs) {
  const out = {};
  if (!qs) return out;
  const parts = String(qs).split('&');
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    const eq = parts[i].indexOf('=');
    const k = eq < 0 ? parts[i] : parts[i].slice(0, eq);
    const v = eq < 0 ? '' : parts[i].slice(eq + 1);
    try { out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); }
    catch (e) { out[k] = v; }
  }
  return out;
}

const KNOWN_ROUTES = ['', 'feed', 'load', 'reset', 'trip', 'settings', 'route', 'days', 'budget', 'checklist', 'photos', 'health', 'countries', 'countries/unlock'];

function knownRoute(r) {
  if (KNOWN_ROUTES.indexOf(r) >= 0) return true;
  if (/^photos\/[A-Za-z0-9_-]{1,64}$/.test(r)) return true;
  if (/^budget\/[A-Za-z0-9_-]{1,64}$/.test(r)) return true;
  if (/^checklist\/[A-Za-z0-9_-]{1,64}$/.test(r)) return true;
  if (/^days\/\d{4}-\d{2}-\d{2}$/.test(r)) return true;
  if (/^days\/[A-Za-z0-9_-]{1,32}$/.test(r)) return true;
  return false;
}

function stripApiPrefix(p) {
  let r = String(p || '').replace(/^\/+/, '');
  if (r === 'api') return '';
  if (r.indexOf('api/') === 0) r = r.slice(4);
  return r;
}

function routeOf(req, query) {
  let path = String(req.url || '/');
  const qi = path.indexOf('?');
  if (qi >= 0) path = path.slice(0, qi);
  let r = stripApiPrefix(path);
  try { r = decodeURIComponent(r); } catch (e) { /* 그대로 둔다 */ }
  r = r.replace(/\/+$/, '');

  /* 리라이트가 목적지 경로(/api/index.js)를 넘겨준 경우 원래 경로를 query 에서 받는다 */
  if (!knownRoute(r)) {
    const alt = stripApiPrefix(query.route || query.path || query['__route'] || '');
    let altDecoded = '';
    try { altDecoded = decodeURIComponent(alt); } catch (e) { altDecoded = alt; }
    altDecoded = altDecoded.replace(/\/+$/, '');
    if (altDecoded && knownRoute(altDecoded)) r = altDecoded;
  }
  if (r === 'index' || r === 'index.js') r = '';
  return r;
}

function readJson(req) {
  const pre = req.body;
  if (pre && typeof pre === 'object' && !Buffer.isBuffer(pre)) return Promise.resolve(pre);
  if (typeof pre === 'string' && pre) {
    try { return Promise.resolve(JSON.parse(pre)); } catch (e) { return Promise.resolve({}); }
  }
  if (Buffer.isBuffer(pre) && pre.length) {
    try { return Promise.resolve(JSON.parse(pre.toString('utf8'))); } catch (e) { return Promise.resolve({}); }
  }
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let size = 0;
    req.on('data', function (c) {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(httpError(413, 'body_too_large', '사진 파일이 너무 커요'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', function () {
      const txt = Buffer.concat(chunks).toString('utf8');
      if (!txt) return resolve({});
      try { resolve(JSON.parse(txt)); } catch (e) { reject(httpError(400, 'bad_json', '요청 본문을 읽을 수 없어요')); }
    });
    req.on('error', function (e) { reject(e); });
  });
}

function cleanB64(v) {
  let s = String(v || '').trim();
  if (!s) return '';
  const comma = s.indexOf(',');
  if (comma >= 0 && s.slice(0, comma).indexOf('data:') === 0) s = s.slice(comma + 1);
  return s.replace(/\s+/g, '');
}

function numOrNull(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

function clampAmount(v) {
  let n = parseInt(String(v).replace(/[^0-9-]/g, ''), 10);
  if (!isFinite(n)) return null;
  n = Math.max(0, Math.min(100000000, n));
  return n;
}

function isDateStr(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

function truthy(v) {
  return v === 1 || v === true || v === '1' || v === 'true' || v === 'yes';
}

/* 예산 항목 배열 정리 (PATCH /api/budget { items }) */
function sanitizeBudgetItems(raw) {
  const out = [], seen = {};
  for (let i = 0; i < raw.length && out.length < 60; i++) {
    const r = raw[i];
    if (!r || typeof r !== 'object') continue;
    const id = String(r.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    if (!id || seen[id]) continue;
    seen[id] = 1;
    const amount = clampAmount(r.amount);
    out.push({
      id: id,
      label: String(r.label == null ? '' : r.label).slice(0, 120),
      note: String(r.note == null ? '' : r.note).slice(0, 400),
      amount: amount == null ? 0 : amount,
      min: clampAmount(r.min) || 0,
      max: clampAmount(r.max) || 0
    });
  }
  return out;
}

/* 준비물 항목 배열 정리 (PATCH /api/checklist { items }) */
function sanitizeChecklistItems(raw) {
  const out = [], seen = {};
  for (let i = 0; i < raw.length && out.length < 100; i++) {
    const r = raw[i];
    if (!r || typeof r !== 'object') continue;
    let id = String(r.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    if (!id || seen[id]) id = 'c' + out.length + '_' + Math.random().toString(36).slice(2, 6);
    seen[id] = 1;
    out.push({
      id: id,
      label: String(r.label == null ? '' : r.label).slice(0, 120) || '새 준비물',
      cat: String(r.cat || r.category || '기타').slice(0, 30),
      hint: String(r.hint == null ? '' : r.hint).slice(0, 300),
      checked: truthy(r.checked) ? 1 : 0
    });
  }
  return out;
}

function newPhotoId() {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function dayIndexOf(trip, dateStr) {
  if (!trip || !isDateStr(dateStr)) return 0;
  if (!isDateStr(trip.from)) return 0;
  const a = Date.parse(trip.from + 'T00:00:00Z');
  const b = Date.parse(dateStr + 'T00:00:00Z');
  if (!isFinite(a) || !isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

/* ----------------------------------------------------------------- router */

async function handle(req, res) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.end();
    return;
  }

  const rawUrl = String(req.url || '/');
  const qi = rawUrl.indexOf('?');
  const query = queryParams(qi >= 0 ? rawUrl.slice(qi + 1) : '');
  const route = routeOf(req, query);

  if (method === 'GET' && (route === '' || route === 'feed' || route === 'load')) {
    const state = await loadPayload();
    sendJson(res, 200, feedBody(state));
    return;
  }

  /* 기본 세트 전체 초기화 — 루트·일정·예산·준비물·여행기간·설정을 seed 기본값(멜버른 시작 → 브리즈번 아웃)으로 되돌린다.
     tg_photos(사진)와 나라 해금 상태(countries)는 건드리지 않는다. */
  if (method === 'POST' && route === 'reset') {
    await mutate(function (st) {
      const fresh = seedState();
      st.trip = fresh.trip;
      st.days = fresh.days;
      st.budget = fresh.budget;
      st.checklist = fresh.checklist;
      st.settings = fresh.settings;
      delete st.routeStops;
      return { reset: true };
    });
    const payload = await loadPayload();
    sendJson(res, 200, feedBody(payload, { reset: true }));
    return;
  }

  if (method === 'GET' && route.indexOf('photos/') === 0) {
    const id = route.slice(7);
    if (!id) throw httpError(400, 'photo_id_required', '사진 번호가 필요해요');
    const dbh = db();
    await ensureSchema(dbh);
    const rows = await dbh.query('SELECT image_data, thumb_data FROM tg_photos WHERE id = $1', [id]);
    if (!rows || !rows.length) throw httpError(404, 'not_found', '사진을 찾을 수 없어요');
    const rec = rows[0];
    const wantThumb = !!(query.t || query.thumb);
    const b64 = wantThumb ? (rec.thumb_data || rec.image_data) : (rec.image_data || rec.thumb_data);
    if (!b64) throw httpError(404, 'not_found', '사진을 찾을 수 없어요');
    sendImage(res, b64);
    return;
  }

  if (method === 'POST' && route === 'photos') {
    const body = await readJson(req);
    await addPhoto(res, body);
    return;
  }

  if (method === 'DELETE' && route.indexOf('photos/') === 0) {
    const id = route.slice(7);
    if (!id) throw httpError(400, 'photo_id_required', '사진 번호가 필요해요');
    await removePhoto(res, id);
    return;
  }

  /* 상세 지도에서 핀 위치(정확한 좌표)를 다시 꽂을 때 */
  if (method === 'PATCH' && route.indexOf('photos/') === 0) {
    const id = route.slice(7);
    if (!id) throw httpError(400, 'photo_id_required', '사진 번호가 필요해요');
    const body = await readJson(req);
    const lat = numOrNull(body.lat);
    const lng = numOrNull(body.lng);
    if (lat == null || lng == null) throw httpError(400, 'latlng_required', '핀을 꽂을 위치 좌표가 필요해요');
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) throw httpError(400, 'bad_latlng', '좌표가 올바르지 않아요');
    const dbh = db();
    await ensureSchema(dbh);
    const hasPlace = Object.prototype.hasOwnProperty.call(body, 'place');
    const place = hasPlace ? String(body.place == null ? '' : body.place).slice(0, 160) : null;
    const cc = String(body.country_code || '').toUpperCase().slice(0, 3);
    const upd = await dbh.query(
      'UPDATE tg_photos SET lat = $2, lng = $3, place = COALESCE($4, place), ' +
      "country_code = CASE WHEN (country_code IS NULL OR country_code = '') AND $5 <> '' THEN $5 ELSE country_code END " +
      'WHERE id = $1 RETURNING id',
      [id, lat, lng, place, cc]
    );
    if (!upd || !upd.length) throw httpError(404, 'not_found', '사진을 찾을 수 없어요');
    const state = await loadPayload();
    sendJson(res, 200, feedBody(state, {
      photo: (state.photos || []).filter(function (p) { return p.id === id; })[0] || { id: id }
    }));
    return;
  }

  if (method === 'PATCH' && route === 'trip') {
    const body = await readJson(req);
    const result = await mutate(function (st) {
      const t = (st.trip && typeof st.trip === 'object') ? st.trip : (st.trip = {});
      if (typeof body.code === 'string' && body.code) t.code = body.code.slice(0, 8).toUpperCase();
      if (typeof body.name === 'string' && body.name) t.name = body.name.slice(0, 60);
      if (isDateStr(body.from)) t.from = body.from;
      if (isDateStr(body.to)) t.to = body.to;
      const nights = parseInt(body.nights, 10);
      if (isFinite(nights) && nights >= 0 && nights <= 365) t.nights = nights;
      const days = parseInt(body.days, 10);
      if (isFinite(days) && days >= 0 && days <= 365) t.days = days;
      const travels = parseInt(body.travelers, 10);
      if (isFinite(travels) && travels >= 0 && travels <= 20) t.travelers = travels;
      return { trip: st.trip };
    });
    sendJson(res, 200, feedBody(result.state, { trip: result.extra.trip }));
    return;
  }

  if (method === 'PATCH' && route === 'route') {
    const body = await readJson(req);
    const raw = body.routeStops;
    if (raw != null && !Array.isArray(raw)) throw httpError(400, 'bad_route', '루트 형식이 올바르지 않아요');
    const list = sanitizeRoute(raw);
    if (list === null) throw httpError(400, 'bad_route', '루트 형식이 올바르지 않아요');
    if (raw != null && list.length < 2) throw httpError(400, 'bad_route', '루트에는 최소 2개의 도시가 필요해요');
    const result = await mutate(function (st) {
      if (list.length) st.routeStops = list;
      else delete st.routeStops;
      return { routeStops: list.length ? st.routeStops : null };
    });
    sendJson(res, 200, feedBody(result.state, { routeStops: result.extra.routeStops }));
    return;
  }

  /* 일정 배열 전체 저장 — 추가·삭제·순서 변경·수정·기본 초기화 */
  if ((method === 'PATCH' || method === 'PUT') && route === 'days') {
    const body = await readJson(req);
    const raw = body.days;
    if (raw == null) {
      /* null 이면 기본 호주 일정으로 초기화 */
      const result = await mutate(function (st) {
        st.days = seedState().days;
        return { days: st.days };
      });
      sendJson(res, 200, feedBody(result.state, { days: result.extra.days }));
      return;
    }
    if (!Array.isArray(raw)) throw httpError(400, 'bad_days', '일정 형식이 올바르지 않아요');
    if (!raw.length) throw httpError(400, 'days_required', '일정은 최소 1개가 필요해요');
    const list = sanitizeDays(raw);
    if (!list.length) throw httpError(400, 'days_required', '일정은 최소 1개가 필요해요');
    if (list.length !== raw.length) throw httpError(400, 'bad_days', '날짜가 올바르지 않은 일정이 있어요');
    const result = await mutate(function (st) {
      st.days = list;
      return { days: st.days };
    });
    sendJson(res, 200, feedBody(result.state, { days: result.extra.days }));
    return;
  }

  if (method === 'PATCH' && route.indexOf('days/') === 0) {
    const key = route.slice(5);
    const body = await readJson(req);
    const result = await mutate(function (st) {
      const d = (st.days || []).filter(function (x) { return x && (x.id === key || x.date === key); })[0];
      if (!d) throw httpError(404, 'unknown_date', '알 수 없는 날짜예요');
      if ('note' in body) d.note = body.note == null ? '' : String(body.note).slice(0, 2000);
      if ('status' in body) {
        if (['planned', 'booked', 'done'].indexOf(body.status) < 0) {
          throw httpError(400, 'bad_status', '잘못된 상태예요');
        }
        d.status = body.status;
      }
      return { day: d };
    });
    sendJson(res, 200, feedBody(result.state, { day: result.extra.day }));
    return;
  }

  if (method === 'PATCH' && route === 'settings') {
    const body = await readJson(req);
    const result = await mutate(function (st) {
      const items = (body.settings && typeof body.settings === 'object') ? body.settings : body;
      if (!st.settings || typeof st.settings !== 'object') st.settings = {};
      for (const k in items) {
        if (k === 'settings') continue;
        const v = items[k];
        if (typeof v === 'string' || typeof v === 'number') st.settings[k] = String(v).slice(0, 200);
      }
      return { settings: st.settings };
    });
    sendJson(res, 200, feedBody(result.state, { settings: result.extra.settings }));
    return;
  }

  if (method === 'PATCH' && (route === 'budget' || route.indexOf('budget/') === 0)) {
    const body = await readJson(req);
    /* 예산 항목 전체 교체 (예: 일정 개편으로 라벨·비고·범위까지 한 번에 갱신) */
    if (route === 'budget' && Array.isArray(body.items)) {
      const list = sanitizeBudgetItems(body.items);
      if (!list.length) throw httpError(400, 'bad_budget', '예산 항목이 올바르지 않아요');
      const result = await mutate(function (st) {
        st.budget = { currency: 'KRW', items: list };
        return {};
      });
      let sum = 0;
      for (let i = 0; i < list.length; i++) sum += list[i].amount || 0;
      sendJson(res, 200, feedBody(result.state, { budget: result.state.budget, total: sum }));
      return;
    }
    const id = route.indexOf('budget/') === 0 ? route.slice(7) : String(body.id || '');
    const amount = clampAmount(body.amount);
    if (!id) throw httpError(400, 'budget_id_required', '알 수 없는 예산 항목이에요');
    if (amount == null) throw httpError(400, 'amount_required', '금액이 필요해요');
    const result = await mutate(function (st) {
      const items = (st.budget && st.budget.items) || [];
      const it = items.filter(function (x) { return x && x.id === id; })[0];
      if (!it) throw httpError(404, 'unknown_item', '알 수 없는 예산 항목이에요');
      it.amount = amount;
      return { item: { id: id, amount: amount } };
    });
    let total = 0;
    const items = (result.state.budget && result.state.budget.items) || [];
    for (let i = 0; i < items.length; i++) total += items[i].amount || 0;
    sendJson(res, 200, feedBody(result.state, { item: result.extra.item, total: total }));
    return;
  }

  if (method === 'PATCH' && (route === 'checklist' || route.indexOf('checklist/') === 0)) {
    const body = await readJson(req);
    /* 준비물 목록 전체 교체 */
    if (route === 'checklist' && Array.isArray(body.items)) {
      const list = sanitizeChecklistItems(body.items);
      if (!list.length) throw httpError(400, 'bad_checklist', '준비물 항목이 올바르지 않아요');
      const result = await mutate(function (st) {
        st.checklist = list;
        return {};
      });
      sendJson(res, 200, feedBody(result.state, { checklist: result.state.checklist }));
      return;
    }
    const id = route.indexOf('checklist/') === 0 ? route.slice(10) : String(body.id || '');
    if (!id) throw httpError(400, 'item_id_required', '알 수 없는 준비물이에요');
    const checked = truthy(body.checked) ? 1 : 0;
    const result = await mutate(function (st) {
      const it = (st.checklist || []).filter(function (x) { return x && x.id === id; })[0];
      if (!it) throw httpError(404, 'unknown_item', '알 수 없는 준비물이에요');
      it.checked = checked;
      return { item: { id: id, checked: checked } };
    });
    let done = 0;
    const list = result.state.checklist || [];
    for (let i = 0; i < list.length; i++) if (list[i].checked) done++;
    sendJson(res, 200, feedBody(result.state, { item: result.extra.item, done: done }));
    return;
  }

  if (method === 'POST' && route === 'checklist') {
    const body = await readJson(req);
    const result = await mutate(function (st) {
      if (!Array.isArray(st.checklist)) st.checklist = [];
      const known = st.checklist.filter(function (x) { return x && x.id === body.id; }).length > 0;
      const it = {
        id: known || !body.id ? 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
                             : String(body.id).slice(0, 40),
        label: String(body.label || '새 준비물').slice(0, 120),
        cat: String(body.cat || body.category || '기타').slice(0, 30),
        hint: String(body.hint || '').slice(0, 300),
        checked: 0
      };
      st.checklist.push(it);
      return { item: it };
    });
    sendJson(res, 200, feedBody(result.state, { item: result.extra.item }));
    return;
  }

  if (method === 'POST' && route === 'countries/unlock') {
    const body = await readJson(req);
    const iso = String(body.iso || body.country_code || '').toUpperCase().slice(0, 3);
    if (!iso) throw httpError(400, 'iso_required', '나라 코드가 필요해요');
    const result = await mutate(function (st) {
      if (!st.countries || typeof st.countries !== 'object') st.countries = {};
      const c = st.countries[iso] || (st.countries[iso] = { status: 'unlocked', unlocked_at: '', cover: '', count: 0 });
      c.status = 'unlocked';
      if (!c.unlocked_at) c.unlocked_at = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      return { country: { iso: iso, status: 'unlocked', name: COUNTRY_KO[iso] || iso } };
    });
    sendJson(res, 200, feedBody(result.state, { country: result.extra.country }));
    return;
  }

  if (method === 'GET' && route === 'health') {
    const dbh = db();
    const loaded = await ensureState(dbh);
    sendJson(res, 200, {
      ok: true,
      mode: 'neon',
      api: API_VERSION,
      driver: typeof client === 'object' && client && client.raw ? 'serverless' : 'http',
      state_id: STATE_ID,
      version: loaded.version,
      photos: await photoTotal(dbh)
    });
    return;
  }

  throw httpError(404, 'unknown_route', '지원하지 않는 요청이에요: ' + method + ' /api/' + route);
}

/* ------------------------------------------------------------ photo write */

async function addPhoto(res, body) {
  const b = (body && typeof body === 'object') ? body : {};
  const b64 = cleanB64(b.image_base64 || b.image || b.dataUrl || '');
  if (!b64) throw httpError(400, 'image_required', '사진 데이터가 없어요');
  if (b64.length > MAX_PHOTO_B64) throw httpError(413, 'image_too_large', '사진이 너무 커요 (다시 시도해 주세요)');

  const raw = Buffer.from(b64, 'base64');
  if (!raw || !raw.length) throw httpError(400, 'bad_base64', '사진 데이터를 읽을 수 없어요');
  if (raw.length > MAX_PHOTO_BYTES) throw httpError(413, 'image_too_large', '사진이 너무 커요 (150KB 이하로 줄여 주세요)');
  if (!(raw[0] === 0xff && raw[1] === 0xd8)) throw httpError(415, 'jpeg_only', 'JPEG 사진만 올릴 수 있어요');

  let thumb = cleanB64(b.thumb_base64 || b.thumbDataUrl || '');
  if (thumb) {
    const traw = Buffer.from(thumb, 'base64');
    if (!(traw[0] === 0xff && traw[1] === 0xd8) || traw.length > MAX_THUMB_BYTES) thumb = '';
  }

  const dbh = db();
  await ensureSchema(dbh);
  const loaded = await ensureState(dbh);
  const trip = loaded.state.trip || {};

  const lat = numOrNull(b.lat);
  const lng = numOrNull(b.lng);
  const takenAt = String(b.taken_at || b.takenAt || '').slice(0, 40);
  const takenDate = takenAt.slice(0, 10);
  let dayDate = '';
  if (isDateStr(takenDate) && isDateStr(trip.from) && isDateStr(trip.to) &&
      takenDate >= trip.from && takenDate <= trip.to) {
    dayDate = takenDate;
  }
  const dayNo = dayDate ? dayIndexOf(trip, dayDate) : 0;
  let cc = String(b.country_code || b.countryCode || b.iso || '').toUpperCase().slice(0, 3);

  const id = newPhotoId();
  const place = String(b.location_name || b.place_name || b.place || '').slice(0, 160);
  const memo = String(b.caption || b.memo || '').slice(0, 500);
  const byWho = String(b.by || '').slice(0, 40) || '남편';
  const stopId = String(b.stop_id || b.stopId || '').slice(0, 40) || null;

  await dbh.query(
    'INSERT INTO tg_photos (id, country_code, stop_id, day, day_date, lat, lng, place, memo, taken_at, by_who, thumb_data, image_data) ' +
    'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
    [id, cc || null, stopId, dayNo, dayDate || null, lat, lng, place, memo,
     takenAt || null, byWho, thumb || null, b64]
  );

  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  if (cc) {
    await mutate(function (st) {
      if (!st.countries || typeof st.countries !== 'object') st.countries = {};
      const c = st.countries[cc] || (st.countries[cc] = { status: 'unlocked', unlocked_at: '', cover: '', count: 0 });
      if (c.status !== 'unlocked') {
        c.status = 'unlocked';
        c.unlocked_at = nowIso;
      }
      if (!c.cover) c.cover = id;
      return {};
    });
  }

  const state = await loadPayload();
  sendJson(res, 200, feedBody(state, {
    photo: (state.photos || []).filter(function (p) { return p.id === id; })[0] || { id: id, country: cc },
    unlocked: cc || ''
  }));
}

async function removePhoto(res, id) {
  const dbh = db();
  await ensureSchema(dbh);
  const del = await dbh.query('DELETE FROM tg_photos WHERE id = $1 RETURNING country_code', [id]);
  if (!del || !del.length) throw httpError(404, 'not_found', '사진을 찾을 수 없어요');
  const iso = del[0].country_code ? String(del[0].country_code) : '';

  if (iso) {
    const left = await dbh.query(
      'SELECT id FROM tg_photos WHERE country_code = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
      [iso]
    );
    const next = (left && left.length) ? left[0].id : '';
    await mutate(function (st) {
      if (!st.countries || typeof st.countries !== 'object') st.countries = {};
      const c = st.countries[iso] || (st.countries[iso] = { status: 'planned', unlocked_at: '', cover: '', count: 0 });
      if (next) {
        c.status = 'unlocked';
        c.cover = next;
      } else {
        c.status = iso === 'AUS' ? 'planned' : 'locked';
        c.unlocked_at = '';
        c.cover = '';
      }
      return {};
    });
  }

  const state = await loadPayload();
  sendJson(res, 200, feedBody(state));
}

/* -------------------------------------------------------------- entrypoint */

async function main(req, res) {
  try {
    const dbh = db();
    if (!dbh) {
      /* 어떤 경로로 들어왔는지 함께 돌려줘 라우팅을 바로 확인할 수 있게 한다 */
      const u = String(req.url || '/');
      const qi = u.indexOf('?');
      const endpoint = String(req.method || 'GET').toUpperCase() + ' /api/' +
        routeOf(req, queryParams(qi >= 0 ? u.slice(qi + 1) : ''));
      sendJson(res, 503, {
        ok: false,
        mode: 'static',
        error: 'no_database_url',
        api: API_VERSION,
        endpoint: endpoint,
        message: '아직 DB가 연결되지 않았어요 (Vercel에 Neon DATABASE_URL을 붙이면 켜집니다)'
      });
      return;
    }
    await handle(req, res);
  } catch (err) {
    const status = err && err.status ? err.status : (err && err.code === 'state_conflict' ? 409 : 500);
    const body = {
      ok: false,
      mode: 'neon',
      error: (err && err.code) || 'server_error',
      message: (err && err.message) || '서버에서 문제가 생겼어요'
    };
    if (status >= 500) {
      try { console.error('[travel-globe api]', err && err.stack ? err.stack : err); } catch (e) { /* noop */ }
    }
    if (res.headersSent) {
      try { res.end(); } catch (e) { /* noop */ }
      return;
    }
    try { sendJson(res, status, body); }
    catch (e) {
      try { res.statusCode = 500; res.end('{"ok":false,"error":"server_error"}'); } catch (e2) { /* noop */ }
    }
  }
}

module.exports = main;
module.exports.config = { api: { bodyParser: { sizeLimit: '6mb' } } };
