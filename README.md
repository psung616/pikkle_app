# 🌍 트래블 글로브 & 호주 로드트립 보드

2.5D 회전 지구본(라이트 트래블 저널 톤)과 2027 호주 동부 캠핑카 로드트립(14박 15일) 보드입니다.

## 구성
- `index.html` — Canvas 2D 회전 지구본(2.5D 블록 팝업 & 앰버 림 글로우) + EXIF GPS 파서 + 4개 탭 호주 보드
- `world-data.js` — Natural Earth 110m 177개국 경량 폴리곤 데이터
- `seed-data.js` — 정적 웹(Vercel) 배포 시 기본 초기 데이터
- `app.py` / `geo_seed.py` — 피클 미니앱용 Flask + SQLite 백엔드
- `docs/spec.md` — 통합 디자인·아키텍처 설계서 (v2.1)

## Vercel 배포 참고
- 정적 프론트엔드는 `vercel.json` 설정으로 바로 배포됩니다.
- 외부 웹에서 다중 기기 실시간 사진·일정 동기화까지 사용하려면 향후 Neon/Supabase 등 클라우드 DB 연동이 필요합니다.
