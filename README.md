# KS 광고 세팅 자동화 (ks-ad-setup) — 설치·운영 가이드

세팅안을 한 번 입력하면 **추적 URL을 자동으로 붙여** ① API 연결 매체는 바로 등록하고 ② 나머지 매체는 세팅 시트(파일)로 내보내는 사내 도구입니다.
작성 2026-12-09 · 스택은 인입 DB 원장(ks-inflow-db)과 같음(Vercel 정적 화면 + `api/` 함수, 로그인·IP 제한 동일).

## 매체별 지원 범위 (1차)

| 매체 | 구조 생성 | 키워드 대량 등록·입찰 | 예산·ON/OFF | 추적 URL |
|---|---|---|---|---|
| 네이버 파워링크 | API (캠페인·광고그룹·텍스트 소재) | API (100개씩) | API | 키워드·소재 URL에 자동 입력 |
| 카카오 키워드광고 | API (캠페인·광고그룹) | API (100개씩) | API | 키워드 랜딩 URL에 자동 입력 |
| 메타 | API (캠페인 생성, 광고세트·광고는 템플릿 복제) | — | API | 매개변수 생성 · 복제 광고 자동 입력(베타) |
| 카카오모먼트 | 세팅 시트 | — | API (캠페인·광고그룹) | URL 생성 |
| 구글 애즈 | 구글 애즈 에디터 CSV | CSV | — | 최종 URL 접미사 생성 |
| 네이버 GFA · 틱톡 · 당근 · 친구톡 | 세팅 시트 | — | — | URL·매개변수 생성 |

- 일정(시작·종료일): 네이버 캠페인 기간, 메타 광고세트 시작·종료에 반영. 카카오 키워드광고는 1차 미지원.
- 메타 광고세트는 타겟·픽셀·최적화 설정을 새로 정하지 않고 **기존 광고세트를 복제**한 뒤 이름·예산·일정만 바꿉니다.

## 안전장치

| 장치 | 내용 |
|---|---|
| 미리보기 전용이 기본 | `SETUP_LIVE=1`을 넣기 전에는 매체에 아무것도 보내지 않음. '보낼 요청 확인'으로 요청 본문만 검토 |
| OFF로 생성 | 새로 만드는 가장 윗단계(새 캠페인 / 기존 캠페인의 새 그룹 / 기존 그룹의 새 키워드)만 OFF. 검수 후 그 하나만 켜면 됨 |
| 실행 확인 창 | 매체·계정·건수 확인 후 체크해야 실행 |
| 실행 권한 | `SETUP_ADMINS`에 적은 이름만 실행(비우면 로그인한 전원). 나머지는 미리보기·내보내기만 |
| 허용 계정 | `SETUP_ACCOUNTS`에 적은 광고계정에만 등록(비우면 제한 없음) |
| 일예산 상한 | `SETUP_MAX_DAILY_BUDGET`(원) 초과 요청 거부(비우면 검사 안 함) |
| 자동 재시도 없음 | 실패 단계는 사유 확인 후 '실패·미실행 단계만 다시'. 중복 등록 방지 |
| 실행 기록 | Supabase `as_setup_log`(요청·응답·실행자) + Mattermost 완료 알림 |

## 설치 (약 15분)

1. GitHub에 새 저장소 `ks-ad-setup`을 만들고 이 폴더를 올립니다.
2. Vercel → Add New Project → 저장소 선택 → Framework **Other** → Deploy.
3. 환경 변수(Settings → Environment Variables)를 넣고 **Redeploy**. 원장과 **같은 값**을 그대로 쓰면 됩니다.

| 구분 | 환경 변수 | 비고 |
|---|---|---|
| 로그인 | `TEAM_PASSWORD`, `TEAM_USERS`, `AUTH_SECRET`, `ALLOWED_IPS` | 원장과 같은 방식. `ALLOWED_IPS` 기본값은 사무실 IP |
| 네이버 파워링크 | `NAVER_SA_API_KEY`, `NAVER_SA_SECRET` (또는 `NAVER_SA_KEYS`) | 원장 키 그대로. 계정 권한은 관리자·운영자 |
| 카카오 | `KAKAO_BIZ_TOKEN` (키워드광고 전용이면 `KAKAO_KEYWORD_TOKEN`) | 원장 '카카오 연결'로 발급한 토큰. 모먼트 ON/OFF·예산은 모먼트 API 권한 승인 필요 |
| 메타 | `META_ACCESS_TOKEN` | **원장 토큰(ads_read)으로는 안 됨** → 시스템 사용자 토큰을 `ads_management` 권한으로 새로 발급. 대행 계정이면 대행사에 자산 권한 요청 |
| 선택 | `META_API_VERSION`(기본 v25.0) | 버전 종료 시 이 값만 변경 |
| 실행 제어 | `SETUP_LIVE`, `SETUP_ADMINS`, `SETUP_ACCOUNTS`, `SETUP_MAX_DAILY_BUDGET` | 예: `SETUP_ADMINS=형지수,한서희` · `SETUP_ACCOUNTS=naver:1234567, meta:1122334455` |
| 기록·알림 | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `MATTERMOST_WEBHOOK_URL` | 없어도 동작 |

4. 실행 기록을 쓰려면 Supabase SQL Editor에서 `supabase/schema.sql`을 한 번 실행합니다(마케팅 OS 프로젝트, 접두어 `as_`).
5. 같은 매체의 두 번째 API 키는 원장처럼 이름 끝에 `_2`를 붙이고, 화면 'API 연결 번호'에 `2`를 넣습니다.

## 켜는 순서 (권장)

1. `SETUP_LIVE` 없이 배포 → 실제 세팅안을 넣고 **보낼 요청 확인**으로 요청 본문 검토.
2. `SETUP_ACCOUNTS`에 테스트할 계정 하나만 넣고 `SETUP_LIVE=1` → 키워드 2~3개짜리 캠페인을 **OFF로 생성** → 매체 화면에서 확인 후 삭제.
3. 아래 '첫 실행 때 확인할 항목'을 매체별로 한 번씩 확인한 뒤 계정 범위를 넓힙니다.

## 첫 실행 때 확인할 항목

개발 중에는 실제 광고계정에 연결하지 않았고, 매체 API를 흉내 낸 서버로만 검증했습니다(`npm test`, 18개 항목). 요청 형식의 근거와 실계정에서 한 번 확인할 부분입니다.

| 매체 | 근거 | 확인할 것 |
|---|---|---|
| 네이버 | 공식 샘플(naver/searchad-apidoc)의 광고그룹·키워드·소재 생성, `PUT ?fields=userLock` | 샘플에 없는 **캠페인 생성**(`POST /ncc/campaigns`), **일예산 변경**(`fields=budget`), **캠페인 기간** 날짜 형식 |
| 카카오 키워드광고 | 카카오 디벨로퍼스 문서(캠페인·광고그룹·키워드) | 비즈채널 목록 조회 경로(안 되면 비즈채널 ID를 직접 입력하도록 수정 필요), 호출 제한 |
| 카카오모먼트 | 카카오 디벨로퍼스 문서(ON/OFF·일예산) | 캠페인 변경은 5초에 1회 제한이라 건당 5초 소요 |
| 메타 | Marketing API 문서(캠페인 생성, `/copies`) | 광고세트 예산 방식에서 `is_adset_budget_sharing_enabled` 처리, URL 매개변수 자동 입력(소재 형식에 따라 실패 가능 → 그때는 미리보기의 매개변수를 직접 입력) |

## 추적 URL 규칙

구성(2026-12-10 결정): `utm_source`=광고매체 · `utm_medium`=노출지면 · `utm_campaign`=**캠페인 ID** · `utm_content`=**소재(광고) ID** · `utm_term`=**그룹 ID**. 화면 아래 '추적 URL 규칙'에서 매체별로 바꿀 수 있고(브라우저 저장), 팀 공통 기본값은 `public/core.js`의 `DEFAULT_RULES`입니다.

| 매체 | ID를 넣는 방법 |
|---|---|
| 네이버 파워링크 · 카카오 키워드광고 | API 등록 때 앞 단계에서 받은 캠페인·그룹 ID로 채움(기존 캠페인·그룹은 입력한 ID). **소재 ID는 넣는 방식 미확정 → 지금은 비움** |
| 메타 | 자동 변수 `{{campaign.id}}` `{{ad.id}}` `{{adset.id}}` |
| 구글 애즈 | ValueTrack `{campaignid}` `{creative}` `{adgroupid}` |
| 틱톡 | 자동 변수 `__CAMPAIGN_ID__` `__CID__`(광고) `__AID__`(광고그룹) |
| 카카오모먼트 · GFA · 당근 · 친구톡 | 세팅 시트에 `{캠페인ID}` `{그룹ID}` `{소재ID}`로 남음 → 매체에 등록한 뒤 실제 ID로 바꿔 넣음 |

- `utm_source`는 원장의 utm 판정표에 있는 값만 씁니다(원장이 utm_source로 매체를 판정).
- 채워지지 않은 ID 자리 표시가 남은 URL은 서버가 매체에 보내지 않습니다.
- 예전에 화면에서 규칙을 저장한 브라우저는 그 값이 우선합니다. '기본값으로'를 누르면 새 규칙이 적용됩니다.

## 사용법

**새 구조 만들기**
1. 브랜드·매체·광고계정 ID·랜딩 URL 입력.
2. 새 캠페인(이름·일예산) 또는 기존 캠페인 선택. 네이버·카카오는 비즈채널 '불러오기'.
3. 엑셀에서 표를 복사해 붙여넣기 — 그룹 설정(그룹명·일예산·기본 입찰가·템플릿 ID·기존 ID), 키워드(그룹명·키워드·입찰가), 소재.
4. **미리보기 만들기** → 건수·추적 URL·실행 단계 확인 → **매체에 등록** 또는 **세팅 시트(.xlsx)**.

**ON·OFF·예산 바꾸기**: 현재 캠페인 불러오기 → 바꿀 칸만 입력 → 미리보기 → 등록.

키워드 조합기 결과는 앞에 그룹명 칸만 붙여 키워드 표에 붙여 넣으면 됩니다.

## 폴더 구조

```
ks-ad-setup/
├─ public/   index.html 화면 · app.js 화면 동작 · core.js 추적 URL·단계 계산(화면·테스트 공용) · logo.png
├─ api/      login.js · status.js 연결 상태 · lookup.js 매체 구조 조회 · run.js 단계 1개 실행
├─ lib/      ops.js 작업 등록부·안전장치 · http.js · log.js · auth.js · ipguard.js
│  └─ media/ naver.js · kakao.js(키워드광고·모먼트) · meta.js
├─ supabase/ schema.sql (as_setup_log)
├─ test/     run.test.js · mock-media.js(매체 API 흉내) · dev-server.js(로컬 실행)
└─ middleware.js  접속 IP 제한
```

로컬 실행: `node test/dev-server.js` → http://localhost:3000 (환경 변수 없이 열면 미리보기·내보내기만 동작).

## 다음 단계 후보

- 구글 애즈 API 등록(현재는 에디터 CSV), GFA API(승인 후), 카카오모먼트 소재 등록
- 키워드 플랫폼에서 '세팅 자동화로 보내기' 연결, UTM 빌더 원장(구글시트)에 생성 URL 자동 기록
- 등록한 캠페인·그룹·소재 ID를 `dim_ad_creative`에 바로 적재(소재ID 매칭 구조 연결)
- 플랫폼 허브에 버튼 추가
