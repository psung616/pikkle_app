# 🌍 트래블 글로브 & 호주 로드트립 보드

2.5D 회전 지구본(라이트 트래블 저널 톤)과 2027 호주 동부 캠핑카 로드트립(14박 15일) 보드입니다.

## 구성
- `index.html` — Canvas 2D 회전 지구본(2.5D 블록 팝업 & 앰버 림 글로우) + EXIF GPS 파서 + 4개 탭 호주 보드
- 보드 🗺️ 탭 — 10개 도시를 지도 핀·도시 칩으로 하나씩 선택하면 카메라가 그 도시로 줌·이동하고, 2.5D 핀 팝업·앰버 림 글로우·펄스 링, 이전/다음 구간 주행거리·시간, 도시별 메모(로컬 저장), 도시별 사진 갤러리가 표시됩니다
- `world-data.js` — Natural Earth 110m 177개국 경량 폴리곤 데이터
- `seed-data.js` — 첫 상태 시드 (정적 웹 초기 데이터 + 서버 자동 시드, 브라우저/서버 공용)
- `api/index.js` — Vercel Node 서버리스 함수 (Neon Postgres 백엔드, `/api/*` 전체)
- `app.py` / `geo_seed.py` — 피클 미니앱용 Flask + SQLite 백엔드
- `docs/spec.md` — 통합 디자인·아키텍처 설계서 (v2.1)

## Vercel 배포 참고
- `vercel.json`이 `/api/(.*)` 를 `api/index.js` 함수로, 나머지를 `index.html` 로 보냅니다.
- 백엔드는 **Neon Postgres** 입니다. Vercel 프로젝트에 Neon 연동을 붙여 `DATABASE_URL`
  (또는 `POSTGRES_URL`) 환경변수가 생기면 자동으로 켜지고, 첫 요청에서 표를 만들고
  `seed-data.js` 로 초기 상태를 채웁니다. 상태는 `tg_state('main')` JSON 한 줄,
  사진은 본문/썸네일을 `tg_photos` 에 나눠 저장합니다.
- 환경변수가 없으면 모든 API가 `503 { ok:false, error:"no_database_url" }` 을 돌려주고,
  프론트엔드는 예전처럼 `localStorage`(`tg_static_state`) 모드로 조용히 내려갑니다.
  이때는 같은 브라우저·같은 기기에서만 유지되고, 사진이 많아지면 저장 공간 한도에 걸립니다.
- DB가 연결되면 상단에 `☁ 함께 저장` 배지가 뜨고, 체크리스트·예산·일정 메모·사진이
  두 휴대폰에 함께 저장·동기화됩니다(다른 탭으로 돌아오거나 새로고침할 때 최신 상태 반영).
  DB 연결 전에 이 브라우저에만 있던 사진은 첫 연결 때 한 번 자동으로 DB로 옮겨집니다.

### API
| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/feed`, `/api/load` | `{ ok, mode:'neon', state }` — 상태 + 사진 목록(썸네일 포함) |
| GET | `/api/photos/:id` | JPEG 원본 (`?t=1` 이면 썸네일, 1년 캐시) |
| POST | `/api/photos` | 사진 추가 · 나라 해금 계산 |
| DELETE | `/api/photos/:id` | 사진 삭제 · 나라 잠금 계산 |
| PATCH | `/api/trip`, `/api/settings`, `/api/budget[/:id]`, `/api/days/:date`, `/api/checklist[/:id]` | 상태 갱신(낙관적 잠금) |
| POST | `/api/checklist`, `/api/countries/unlock` | 준비물 추가 · 나라 수동 해금 |
| POST | `/api/reset` | 기본 세트 전체 초기화(루트·일정·예산·준비물·여행기간 → seed 멜버른 시작 세트, 사진 유지) |
| GET | `/api/health` | 연결 확인 |
