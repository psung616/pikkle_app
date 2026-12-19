/* 시드 데이터 · 브라우저(window.SEED_DATA)와 Vercel 서버리스 함수(module.exports)가 함께 씁니다.
   정적 호스팅에서는 이 값이 초기 데이터가 되고, Neon DB가 연결되면 서버가 이 값으로 첫 상태를 채웁니다. */
(function (root, data) {
  if (typeof module === 'object' && module && module.exports) module.exports = data;
  if (root) root.SEED_DATA = data;
})(typeof window !== 'undefined' ? window : null, {
  "budget": {
    "currency": "KRW",
    "items": [
      {
        "id": "flight",
        "label": "항공권 (멜버른 인 · 브리즈번 아웃, 20kg 포함)",
        "amount": 1800000,
        "min": 1750000,
        "max": 1880000,
        "note": "남방 3/25 인 + 젯스타 4/8 아웃 2인 ₩1,682,296 + 젯스타 20kg 12~17만 (대안 남방 다구간 ₩1,875,200)"
      },
      {
        "id": "campervan",
        "label": "캠핑카 12일 편도 (면책 포함)",
        "amount": 1190000,
        "min": 1150000,
        "max": 1300000,
        "note": "Spaceships Alpha Budget 12일 A$966 + 부분면책 A$360 = A$1,326(약 115만) · 완전면책 약 126만 · 편도수수료 0"
      },
      {
        "id": "fuel",
        "label": "유류비 (약 2,250km)",
        "amount": 480000,
        "min": 450000,
        "max": 530000,
        "note": "약 1,940km + 데이 트립 300km · U91 A$2.00/L · 12L/100km → 약 270L ≈ A$540"
      },
      {
        "id": "camp",
        "label": "캠핑장 11박 (합법 무료·초저가 조합)",
        "amount": 225000,
        "min": 220000,
        "max": 290000,
        "note": "11박 A$257.34 ≈ 22.4만 · Bethanga A$10 + Cotter A$37 + Lane Cove A$98 + Tattersalls A$6 + Burdett 무료 + Mullumbimby A$35 + Canungra A$25 + Rosewood A$15.5×3"
      },
      {
        "id": "food",
        "label": "식비 15일 (취사 중심)",
        "amount": 360000,
        "min": 300000,
        "max": 440000,
        "note": "ALDI·Coles 장보기 2회 + 커피·간식 + 외식 2~3회 · 멜버른 첫날 장보기"
      },
      {
        "id": "hotel",
        "label": "호텔 2박 (3/26 멜버른 · 4/7 브리즈번)",
        "amount": 173000,
        "min": 170000,
        "max": 210000,
        "note": "3/26 Maruve Guesthouse ₩85,605 + 4/7 Airway Motel ₩87,827 (공항 10~12분)"
      },
      {
        "id": "etc",
        "label": "기타 (교통·입장료·세탁·예비)",
        "amount": 200000,
        "min": 150000,
        "max": 250000,
        "note": "시드니 메트로·페리 A$30~40 · 국립공원 차량 입장 A$8 · 세탁·예비"
      }
    ]
  },
  "checklist": [
    {
      "cat": "서류",
      "checked": 0,
      "hint": "한국 면허 + IDP · 출국 전 운전면허시험장",
      "id": "idp",
      "label": "국제운전면허증 발급"
    },
    {
      "cat": "서류",
      "checked": 0,
      "hint": "앱(ETA)·온라인(601) · 수일 소요",
      "id": "eta",
      "label": "호주 ETA 비자 신청"
    },
    {
      "cat": "서류",
      "checked": 0,
      "hint": "2인 모두 확인",
      "id": "passport",
      "label": "여권 유효기간 6개월 이상 확인"
    },
    {
      "cat": "예약",
      "checked": 0,
      "hint": "2인 약 175~188만 · 남방 3/25 멜버른 인 + 젯스타 4/8 브리즈번 아웃",
      "id": "flight_book",
      "label": "항공권 예약 확인"
    },
    {
      "cat": "예약",
      "checked": 0,
      "hint": "스타터 기내 7kg · 온라인 20kg ≈ 1인 A$70~100 (현장 A$170)",
      "id": "baggage",
      "label": "젯스타 20kg 수하물 온라인 추가"
    },
    {
      "cat": "예약",
      "checked": 0,
      "hint": "3/27 13:00 윌리엄스타운 픽업 → 4/7 15:00 이글팜 반납 · A$1,326 약 115만 · 편도수수료 0",
      "id": "camper_book",
      "label": "캠핑카 예약 (Spaceships 편도 12일)"
    },
    {
      "cat": "예약",
      "checked": 0,
      "hint": "Cotter A$37 · Lane Cove A$98 · Tattersalls A$6 · Mullumbimby A$35 · Canungra A$25 · Rosewood A$15.5",
      "id": "camp_easter",
      "label": "부활절 연휴 캠핑장 사전 예약"
    },
    {
      "cat": "예약",
      "checked": 0,
      "hint": "비전기 2인 A$49/박 (2박 A$98) · 노스라이드 메트로 도보 10분",
      "id": "sydney_park",
      "label": "Discovery Parks – Lane Cove 2박 예약"
    },
    {
      "cat": "예약",
      "checked": 0,
      "hint": "3/26 Maruve ₩85,605 · 4/7 Airway Motel ₩87,827 (공항 10~12분)",
      "id": "hotel_book",
      "label": "호텔 2박 예약"
    },
    {
      "cat": "서류",
      "checked": 0,
      "hint": "캠핑카 운전·면책(Excess) 특약 확인",
      "id": "insurance",
      "label": "여행자 보험 가입"
    },
    {
      "cat": "장비",
      "checked": 0,
      "hint": "220~240V · 3핀",
      "id": "adapter",
      "label": "호주 변환 어댑터 (I타입)"
    },
    {
      "cat": "장비",
      "checked": 0,
      "hint": "시골 구간은 텔스트라가 넓음",
      "id": "sim",
      "label": "유심·eSIM (텔스트라/옵터스)"
    },
    {
      "cat": "장비",
      "checked": 0,
      "hint": "캠핑카 12V 충전",
      "id": "power",
      "label": "차량용 충전기·보조배터리"
    },
    {
      "cat": "건강",
      "checked": 0,
      "hint": "SPF50+ · 모기 기피제 · 상비약",
      "id": "meds",
      "label": "상비약·모기 기피제·선크림"
    },
    {
      "cat": "장비",
      "checked": 0,
      "hint": "픽업일 멜버른 ALDI/Coles에서 7~8일분",
      "id": "cook",
      "label": "캠핑 취사도구·첫 장보기"
    },
    {
      "cat": "서류",
      "checked": 0,
      "hint": "카드 위주 · Bethanga는 현금함",
      "id": "cash",
      "label": "해외수수료 없는 카드·소액 현금"
    }
  ],
  "countries": {
    "AUS": {
      "count": 0,
      "cover": "",
      "status": "planned",
      "unlocked_at": ""
    }
  },
  "days": [
    {
      "by": "",
      "date": "2027-03-25",
      "day": 0,
      "drive": "운전 없음",
      "id": "2027-03-25",
      "note": "✈️ 중국남방 2구간 · 기내 1박\nCZ3062 16:15 인천 → 19:15 광저우 · 1h45 경유 → CZ321 21:00 → 09:45 멜버른\n여권·ETA·IDP 확인 · 남방 위탁 포함 · 2인 ₩1,682,296\nhttps://www.google.com/travel/flights/",
      "route": "인천 16:15 → 광저우 21:00 → 멜버른",
      "status": "planned",
      "title": "인천 출발 · 광저우 경유"
    },
    {
      "by": "",
      "date": "2027-03-26",
      "day": 1,
      "drive": "운전 없음",
      "id": "2027-03-26",
      "note": "🏨 Maruve Guesthouse · ₩85,605\n09:45 멜버른 도착 · 공항 12분 · 전용욕실 · 7.4\n대안 City Square ₩94,662 · Queen Victoria ₩97,278\n3/26 성금요일 — 일부 상점 휴무\nhttps://www.booking.com/searchresults.en-gb.html?ss=Melbourne%2C%20Victoria%2C%20Australia&checkin=2027-03-26&checkout=2027-03-27&group_adults=2&no_rooms=1&group_children=0&selected_currency=KRW&order=price",
      "route": "공항 → 시내 (스카이버스·택시)",
      "status": "planned",
      "title": "멜버른 도착 · 시내 1박"
    },
    {
      "by": "",
      "date": "2027-03-27",
      "day": 2,
      "drive": "약 350km · 4시간",
      "id": "2027-03-27",
      "note": "⛺ Bethanga Rec Reserve · A$10\n10:00 Spaceships 윌리엄스타운(42 Macaulay St) 픽업 → 마트 → 비치워스 경유\n비전기 A$10 · 전기 A$15 · 샤워·설거지 · 주립숲 무료 대안\n알버리 쇼그라운드 3/25~29 폐쇄\nhttps://www.visitalburywodonga.com/wp-content/uploads/2025/12/Places-to-Stay-2.pdf",
      "route": "윌리엄스타운 → 비치워스 → 베탕가",
      "status": "planned",
      "title": "캠핑카 픽업 → 베탕가 1박"
    },
    {
      "by": "",
      "date": "2027-03-28",
      "day": 3,
      "drive": "약 370km · 4시간",
      "id": "2027-03-28",
      "note": "⛺ Cotter Campground · A$36.84\n오후 국회의사당 · 벌리 그리핀 호수 산책\n온수 샤워·식수·BBQ · 전기 없음 · 예약 필수 · ACT 무료 차박 없음\nhttps://www.parks.act.gov.au/find-a-nature-park/murrumbidgee-river-corridor/cotter-campground",
      "route": "베탕가 → 알버리 → 캔버라",
      "status": "planned",
      "title": "알버리 → 캔버라 · 코터 1박"
    },
    {
      "by": "",
      "date": "2027-03-29",
      "day": 4,
      "drive": "약 290km · 3시간 20분",
      "id": "2027-03-29",
      "note": "⛺ Lane Cove · A$49/박 (2박 A$98)\n오전 전쟁기념관 · 국회의사당 · 마운트 에인슬리 전망대\n노스라이드 메트로 도보 10분 · 2.1m 지하주차장 금지\nhttps://www.discoveryholidayparks.com.au/caravan-parks/new-south-wales/sydney/lane-cove",
      "route": "캔버라 → 시드니 Lane Cove",
      "status": "planned",
      "title": "캔버라 관광 → 시드니 1박째"
    },
    {
      "by": "",
      "date": "2027-03-30",
      "day": 5,
      "drive": "운전 없음",
      "id": "2027-03-30",
      "note": "🚶 도보 · 메트로 · 페리\n오페라하우스 · 하버브리지 · 록스 마켓 · 달링 하버\n도심 차박 불가 → 레인 코브 2박째 (A$98)",
      "route": "오페라하우스 → 하버브리지 → 록스 마켓",
      "status": "planned",
      "title": "시드니 시내 관광 (2박째)"
    },
    {
      "by": "",
      "date": "2027-03-31",
      "day": 6,
      "drive": "약 220km · 2시간 50분",
      "id": "2027-03-31",
      "note": "⛺ Tattersalls · A$6\n스톡턴 비치 모래언덕 · 넬슨 베이 산책\n무료 + 예약수수료 · 샤워·전기 없음 · 온라인 예약 필수\n대안 Mungo Brush A$32\nhttps://www.nationalparks.nsw.gov.au/camping-and-accommodation/campgrounds/tattersalls-campground",
      "route": "시드니 → 스톡턴 비치 → 카루아",
      "status": "planned",
      "title": "포트 스티븐스 → 카루아 NP"
    },
    {
      "by": "",
      "date": "2027-04-01",
      "day": 7,
      "drive": "약 370km · 4시간 (최장)",
      "id": "2027-04-01",
      "note": "⛺ Burdett Park · 무료\n최장 이동일 · 아침 일찍 출발 · 빅바나나·제티 해변 경유\n무료 최대 48시간 · 화장실만 · 만차 시 Bellingen Showground A$31\nhttps://www.bellingen.nsw.gov.au/Development/Public-health-and-safety-services-and-approvals/Ranger-Services/Illegal-camping",
      "route": "카루아 → 코프스 하버 → 벨링겐",
      "status": "planned",
      "title": "코프스 하버 → 벨링겐"
    },
    {
      "by": "",
      "date": "2027-04-02",
      "day": 8,
      "drive": "약 235km · 2시간 40분",
      "id": "2027-04-02",
      "note": "⛺ Mullumbimby Showground · A$35\n케이프 바이런 등대 경유 · 바이런에서 북쪽 20분\n샤워·전기(유료)·식수 · 바이런 시내 차박 불법\nhttps://www.mullumbimbyshowground.org.au/camping",
      "route": "벨링겐 → 바이런 베이 → 멀럼빔바이",
      "status": "planned",
      "title": "바이런 베이 → 멀럼빔바이"
    },
    {
      "by": "",
      "date": "2027-04-03",
      "day": 9,
      "drive": "약 110km · 1시간 40분",
      "id": "2027-04-03",
      "note": "⛺ Canungra Showgrounds · A$25\n서퍼스 파라다이스 해변 → 내륙 30분\n샤워(유코인)·식수·바비큐 · QLD 방학 성수기 예약 권장\nhttps://canungrabushcamping.com/pricing/",
      "route": "멀럼빔바이 → 골드코스트 → 캐눈그라",
      "status": "planned",
      "title": "골드코스트 → 캐눈그라"
    },
    {
      "by": "",
      "date": "2027-04-04",
      "day": 10,
      "drive": "약 95km · 1시간 40분",
      "id": "2027-04-04",
      "note": "⛺ Rosewood Showgrounds · A$15.5\n사우스뱅크 · 스토리 브리지 · 퀸스트리트몰\n샤워·식수·덤프포인트 · CBD 45분 · 시내 차박 금지\nhttps://www.visitipswich.com.au/rosewood-showgrounds-camping-facility/",
      "route": "캐눈그라 → 브리즈번 시내 → 로즈우드",
      "status": "planned",
      "title": "브리즈번 → 로즈우드 1박째"
    },
    {
      "by": "",
      "date": "2027-04-05",
      "day": 11,
      "drive": "데이 트립 약 120km",
      "id": "2027-04-05",
      "note": "⛺ Rosewood Showgrounds · 2박째\n로즈우드역 전철 50분 또는 차로 골드코스트 1시간\n오후 장보기 · 세탁 · 휴식",
      "route": "로즈우드 → 브리즈번/골드코스트 → 로즈우드",
      "status": "planned",
      "title": "브리즈번·골드코스트 데이 트립"
    },
    {
      "by": "",
      "date": "2027-04-06",
      "day": 12,
      "drive": "데이 트립 약 100~250km",
      "id": "2027-04-06",
      "note": "⛺ Rosewood Showgrounds · 3박째\n사우스뱅크 · 마운트 쿠사 전망대 · 원하면 누사(편도 2시간)\n캠핑카 짐 정리 · 연료 만땅",
      "route": "로즈우드 → 브리즈번/선샤인 코스트 → 로즈우드",
      "status": "planned",
      "title": "브리즈번·선샤인 코스트 여유일"
    },
    {
      "by": "",
      "date": "2027-04-07",
      "day": 13,
      "drive": "약 50km · 45~50분",
      "id": "2027-04-07",
      "note": "🏨 Airway Motel · ₩87,827\n오전 Spaceships 이글팜(31 Bunya St) 반납 · 연료 만땅·클리닝\n공항·이글팜 10분 · 대안 K2 ₩90,352 · Budget Hotel ₩84,654\nhttps://www.booking.com/searchresults.en-gb.html?ss=Brisbane%2C%20Queensland%2C%20Australia&checkin=2027-04-07&checkout=2027-04-08&group_adults=2&no_rooms=1&group_children=0&selected_currency=KRW&order=price",
      "route": "로즈우드 → 이글팜 반납 → 브리즈번(애스컷)",
      "status": "planned",
      "title": "캠핑카 반납 → 브리즈번 호텔"
    },
    {
      "by": "",
      "date": "2027-04-08",
      "day": 14,
      "drive": "운전 없음",
      "id": "2027-04-08",
      "note": "✈️ 젯스타 직항\n08:00~08:30 공항 이동 · 11:10 브리즈번 출발 → 20:00 인천 도착\n20kg 위탁 온라인 사전 결제 확인 (스타터 기내 7kg)",
      "route": "브리즈번 → 인천 (젯스타 직항)",
      "status": "planned",
      "title": "11:10 브리즈번 → 20:00 인천"
    }
  ],
  "photo_count": 0,
  "photos": [],
  "settings": {
    "aud_rate": "870",
    "campervan_class": "van",
    "free_plan": "melbourne",
    "spouse_name": ""
  },
  "trip": {
    "from": "2027-03-25",
    "to": "2027-04-08",
    "days": 15,
    "nights": 14,
    "travelers": 2,
    "code": "AUS",
    "name": "호주"
  }
});
