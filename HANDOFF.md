# HANDOFF.md — 트래블 글로브 & 호주 로드트립 보드 (`psung616/pikkle_app`)

> 최종 갱신: 2026-12-18  
> 이 문서는 다른 AI 에이전트(또는 개발자)가 저장소를 열자마자 전체 구조, 서버·DB 연결 현황, 제약사항, 다음 작업 포인트를 즉시 파악하고 이어서 개발할 수 있도록 작성한 인수인계 문서입니다.

---

## 1. 프로젝트 개요 & 라이브 URL

- **GitHub 저장소**: `https://github.com/psung616/pikkle_app` (기본 브랜치: `main`)
- **프로덕션 URL**: `https://pikkleapp.vercel.app/` (Vercel Hobby 플랜, `main` 푸시 시 자동 배포)
- **목적**:
  1. **2.5D 회전 지구본** — 라이트 트래블 저널 톤(`#F5F0E6` / `#DCE5E8` / `#F59E0B`), 사진 업로드·GPS 위치 기반으로 방문 국가 해금(2.5D 블록 돌출 + 앰버 림 글로우)
  2. **호주 동부 캠핑카 로드트립 보드** — 2027-03-25 ~ 2027-04-08 (14박 15일, 성인 2인 부부), **멜버른 시작 → 브리즈번 아웃 편도 루트**(멜버른 → 비치워스 → 올버리 → 캔버라 → 시드니 → 포트 스티븐스 → 코프스 하버·벨링겐 → 바이런 베이·멀럼빔바이 → 골드코스트·캐눈그라 → 브리즈번, 10개 거점 약 1,940km, 로즈우드 3박 포함) 및 가성비 일정·예산(2인 약 419~490만 원, 항공 175~188만·편도 캠핑카 Spaceships 115~130만·캠프 11박 22~29만)·캠핑카/숙소 링크·준비물·포토 로그 실시간 공유

---

## 2. 인프라 & 서버/DB 연결 현황

> ⚠️ 보안상 실제 접속 문자열·비밀번호는 저장소에 포함하지 않습니다. 연결 여부와 환경변수 키 이름만 기록합니다.

- **호스팅**: **Vercel** (프로젝트명 `pikkleapp`, `main` 브랜치 연동 자동 배포)
- **데이터베이스**: **Neon Serverless Postgres** (Vercel Storage / Marketplace 연동 완료)
- **연결 상태**: 라이브 `/api/health` 기준 `{"ok":true,"mode":"neon","driver":"serverless"}` 정상 동작 확인됨
- **사용 환경변수** (`api/index.js`가 아래 순서로 탐색):
  1. `DATABASE_URL` (기본)
  2. `POSTGRES_URL`
  3. `DATABASE_URL_UNPOOLED`
  4. `POSTGRES_URL_NON_POOLING`
  5. `NEON_DATABASE_URL`
- **자동 마이그레이션 & 시드**:
  - 별도 SQL 수동 실행 없이 `api/index.js` 첫 요청 시 `CREATE TABLE IF NOT EXISTS`로 테이블·인덱스를 자동 생성합니다.
  - `tg_state`의 `'main'` 행이 비어 있으면 `seed-data.js` 내용을 자동으로 DB에 적재합니다.

---

## 3. 저장소 파일 구조

| 파일 | 역할 | 비고 |
| --- | --- | --- |
| `index.html` | 전체 프론트엔드 (HTML/CSS/JS 인라인) | 2.5D 지구본 + 호주 10도시 2.5D 지도 + 상세 지도(Leaflet CDN 토글) + 4개 탭 |
| `world-data.js` | Natural Earth 110m 177개국 경량 폴리곤 | 국가 클릭 판별 및 GPS→국가 매핑에 사용 |
| `seed-data.js` | 초기 여행·일정·예산·체크리스트 데이터 | `window.SEED_DATA`(브라우저)와 `module.exports`(서버) 공용 |
| `api/index.js` | Vercel Node.js Serverless API (`/api/*`) | Neon DB 연결, CRUD, 낙관적 잠금, 사진 바이너리 서빙 |
| `package.json` | Node 의존성 (`@neondatabase/serverless` `^1.2.2`) | `engines.node`: `22.x` |
| `vercel.json` | Vercel 라우팅 설정 | `/api/(.*)` → `/api`, 그 외 → `/index.html` |
| `docs/spec.md` | 초기 v2.1 디자인·아키텍처 설계서 | 참고용 명세 |
| `app.py`, `geo_seed.py` | 피클 미니앱 런타임용 Flask/SQLite 파일 | Vercel 배포에서는 실행되지 않음 (참고/호환용 보존) |

---

## 4. DB 스키마 & API 명세 (`api/index.js`)

### DB 테이블
1. **`tg_state`**
   - `id TEXT PRIMARY KEY` (현재 `'main'`)
   - `data JSONB NOT NULL` (여행 기본정보, `days`, `budget`, `checklist`, `settings`, `countries`)
   - `version INT NOT NULL DEFAULT 1` (부부 동시 수정 덮어쓰기 방지용 낙관적 잠금; 충돌 시 최대 5회 재시도 후 409 `state_conflict`)
   - `updated_at TIMESTAMPTZ DEFAULT NOW()`
2. **`tg_photos`**
   - `id TEXT PRIMARY KEY`
   - `country_code`, `stop_id`, `day`, `day_date`, `lat`, `lng`, `place`, `memo`, `taken_at`, `by_who`
   - `thumb_data TEXT` (base64 썸네일), `image_data TEXT` (base64 본문, 150KB 상한 검증)
   - `created_at TIMESTAMPTZ DEFAULT NOW()`

### API 엔드포인트
- `GET /api/health` — DB 연결 상태 및 버전/사진 수 확인
- `GET /api/feed`, `GET /api/load` — 전체 상태 + 사진 목록(`thumb_data` 포함, `image_data` 제외)
- `GET /api/photos/:id` — JPEG 바이너리 반환 (`?t=1`이면 썸네일, `Cache-Control: public, max-age=31536000, immutable`)
- `POST /api/photos` — 사진 업로드, GPS 기반 국가 판별 및 `countries` 해금·커버 갱신
- `PATCH /api/photos/:id` — 사진 핀 위치 수정 (`lat`, `lng`, 선택 `place`·`country_code`) · 상세 지도에서 핀 꽂기/드래그 저장 시 사용
- `DELETE /api/photos/:id` — 사진 삭제 및 국가 잠금/해금 상태 재계산
- `PATCH /api/trip`, `PATCH /api/settings`, `PATCH /api/route`, `PATCH /api/days`, `PATCH /api/budget`, `PATCH /api/days/:id`, `PATCH /api/checklist/:id`
- `PATCH /api/budget` — `{ id, amount }`로 한 항목 금액 수정, 또는 `{ items: [{ id, label, note, amount, min, max }] }`로 예산 항목 전체 교체(라벨·비고·범위 포함, 2026-12-18 추가)
- `PATCH /api/checklist` — `{ id, checked }`로 체크, 또는 `{ items: [{ id, label, cat, hint, checked }] }`로 준비물 목록 전체 교체(2026-12-18 추가)
- `POST /api/reset` — **기본 세트 전체 초기화**(2026-12-18 추가). `tg_state.data`의 `trip`·`days`·`budget`·`checklist`·`settings`를 `seed-data.js`(멜버른 시작 → 브리즈번 아웃 기본 세트)로 되돌리고 `routeStops`(커스텀 루트)를 지웁니다. `tg_photos`(사진)와 `countries` 해금 상태는 유지. 응답은 `feedBody(loadPayload(), { reset: true })`.
- `PATCH /api/days` (PUT도 동일) — 전체 일정 배열 저장. 본문 `{ days: [{ id, date:'YYYY-MM-DD', title, route, drive, note, status, by }] }` (최소 1개~100개, 서버에서 검증·정리). `id`가 없으면 날짜로 채우고, `day`(일차) 번호는 배열 순서대로 자동 재번호(맨 앞이 `day:0` 출국이면 0,1,2… 아니면 1부터). `{ days: null }`이면 기본 시드 일정 16개로 초기화. 응답의 `days`가 저장된 최종 배열이다.
- `PATCH /api/days/:id` — 일정 한 건의 `note`·`status`만 패치(기존 `PATCH /api/days/:date` 호환 유지 — id로 먼저 찾고 없으면 날짜로 찾음).
- `PATCH /api/route` — 루트 편집 저장. 본문 `{ routeStops: [{ id, name, sub, nights, memo, lat, lng, day, preset }] }` (2~60개, 서버에서 검증·정리). `{ routeStops: null }`이면 저장된 커스텀 루트를 지우고 기본 호주 10개 도시 루트로 초기화합니다. 상태는 `tg_state.data.routeStops`에 들어가며 없으면 기본 `DEFAULT_STOPS`를 씁니다.
- `POST /api/checklist`, `POST /api/countries/unlock`

---

## 5. 프론트엔드 동작 규칙 & 수정 시 주의사항

1. **정적/서버 모드 자동 분기 (`IS_STATIC`)**
   - 부팅(`boot()`) 시 `GET api/feed`를 먼저 호출합니다.
   - HTTP 200이면 Neon 공유 모드(`IS_STATIC = false`, 상단 배지 `☁ 함께 저장`)로 동작하며, 탭 전환·복귀 시 `refresh()`로 동기화합니다.
   - `503 (no_database_url)` 등 DB 미연결 시 자동으로 `localStorage('tg_static_state')` 폴백(`이 기기에만`)으로 전환됩니다.
   - DB 연결 전 브라우저에만 올렸던 사진이 있으면 첫 연결 시 1회 자동 업로드합니다(체크리스트·메모·예산은 자동 병합하지 않고 서버 상태를 기준으로 삼음).
2. **호주 10개 거점 도시 전용 2.5D 지도 (`#routeMap`)**
   - 기본 방문 도시 10곳(멜버른·비치워스·올버리·캔버라·시드니·포트 스티븐스·코프스 하버·바이런 베이·골드코스트·브리즈번 — 멜버른 시작 → 브리즈번 아웃 편도)은 `DEFAULT_STOPS`로 두고, 화면에 그려지는 실제 루트 배열은 `STOPS`입니다. `renderAll()`이 `S.routeStops`(커스텀 루트) 또는 `DEFAULT_STOPS`로 `STOPS`를 다시 채웁니다(`applyRouteToStops`). 출발·귀환 브리즈번(`bri`·`bri2`)처럼 같은 좌표의 거점은 일러스트 핀·Leaflet 마커를 살짝 비켜 그려 번호가 가려지지 않게 합니다.
   - 루트·포토맵 카드의 `✏️ 루트 편집`(`#routeModal`)에서 도시·경유지를 추가(프리셋 20곳/직접 입력+지도 클릭 좌표)·중간 삽입·↑↓ 순서 변경·수정(박수·메모)·삭제·기본 루트 초기화를 할 수 있고, 저장하면 지도(일러스트·Leaflet)·칩 바·도시 상세 카드·총 거리(확정 구간 표 `LEGS`, 그 외 직선거리×1.25)가 즉시 갱신됩니다. 일러스트 지도 범위(`MAPB`)는 먼 곳을 넣으면 자동으로 넓어집니다.
   - 포인터 드래그 팬(`pointerdown/move/up`, `6px` 기준 탭/드래그 분리) 및 두 손가락 핀치 / `⌘/Ctrl + 휠` 확대를 지원합니다.
   - 도시 선택 시 세로 스크롤이 튀지 않도록 `scrollIntoView` 대신 칩 컨테이너 가로 스크롤(`centerChip`)만 사용합니다.
3. **호주 보드 일정 탭 편집 (`S.days`)**
   - 탭 라벨·상단 요약·레프트바 `AU 호주 일정 (N일)`은 모두 `S.days.length`와 배열 순서를 그대로 따른다(하드코딩 아님). 각 일정 카드의 배지는 순서대로 `출국`(맨 앞이 `day:0`일 때) → `1일`, `2일`….
   - 카드마다 `＋ 이 아래에 일정 추가`(중간 삽입), `↑`/`↓`(순서 변경), `✏️`(날짜·상태·제목·구간·거리·메모 인라인 수정), `🗑`(확인 후 삭제, 최소 1개 유지)를 제공하고, 탭 상·하단의 `＋ 일정 추가`·`↺ 기본 일정 초기화`(확인 후 시드 복원)와 함께 `PATCH /api/days`로 통째로 저장한다. 변경 즉시 `renderAll(true)`로 레프트바·탭 라벨까지 갱신되며, 레프트바 일정 목록은 날짜순 재정렬 없이 사용자가 정한 배열 순서를 따른다.
   - 일정은 `id`(없으면 날짜)로 식별한다(`data-day-id`, 카드 열림 상태 `openDay`도 id 기준). 메모·상태의 빠른 수정은 `PATCH /api/days/:id`를 쓴다.
4. **피클 런타임 전용 코드 가드**
   - `embed/googlemap/...` iframe은 `window.initialData && window.initialData.trip`이 있을 때만 렌더링합니다(Vercel에서 404 방지).
5. **외부 리소스**
   - 기본 화면은 예전처럼 외부 JS/CSS CDN 없이 동작합니다.
   - **상세 지도(`mapMode='detail'`)만** Leaflet 1.9.4(CDN: unpkg → 실패 시 cdnjs 폴백, `ensureLeaflet()`)와 OpenStreetMap 표준 타일(`tile.openstreetmap.org`, API 키 불필요)을 사용합니다. 다크 모드는 같은 타일에 CSS 필터(`.tile-dark`)를 씌워 도로·건물 디테일을 유지하며, 테마 전환 시 타일 레이어를 자동 교체합니다(CARTO basemap은 API 키를 요구해 "API KEY REQUIRED" 워터마크 타일이 나와서 불가). 타일·CDN이 막히면 "다시 시도" 안내가 뜨고 일러스트 지도는 그대로 동작합니다.
   - 사진 핀은 `S.photos`의 `lat`/`lng`를 그대로 쓰며, 상세 지도에서 "📍 지도에서 핀 위치 지정"(사진 선택→지도 클릭/드래그→저장) 또는 기존 핀 드래그 후 저장하면 `PATCH /api/photos/:id`(정적 모드는 `localApi`)로 좌표가 저장됩니다. 사진 업로드 모달의 "📍 지도에서 핀"으로 미니 Leaflet 지도를 띄워 위치를 고를 수도 있습니다.

---

## 6. 다음 작업 시 바로 이어받을 포인트

- **실기기 모바일(iOS Safari) 확인**: 두 손가락 핀치 줌 및 390px 폭 레이아웃 세부 여백 확인
- **다중 여행 확장**: 현재 `tg_state`가 `'main'`(호주) 단일 키 기준이므로, 다른 나라 여행을 추가할 경우 `trip_id`별 키 분리 또는 `tg_trips` 테이블 추가 필요
- **기본 세트 전체 초기화**: `🧳 준비물·공유` 탭 맨 아래 `↺ 기본 세트 전체 초기화` → 확인 박스("멜버른 시작 기본 세트(루트·일정·예산·준비물)로 초기화할까요? 올린 사진은 유지됩니다."). DB 모드는 `POST /api/reset`, 정적/localStorage 모드는 `localResetAll()`(seed-data의 trip·days·budget·checklist·settings 복원, `routeStops` 삭제, `photos`·`countries` 유지). 루트 편집의 `↺ 기본 루트로 초기화`와 일정 탭의 `↺ 기본 일정 초기화`도 같은 멜버른 시작 기본 세트로 돌아갑니다.
- **사진 저장량 증가 대비**: 현재 Neon `BYTEA/TEXT`에 150KB 이하 압축본을 저장하므로 수백 장까지는 무리 없으나, 대용량 원본 보관이 필요해지면 Vercel Blob / Cloudflare R2 등으로 스토리지 분리 권장
