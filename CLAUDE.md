# KS 광고 세팅 자동화 (ks-ad-setup)

KS오토플랜 마케팅팀의 디지털 광고 매체 세팅 자동화 사내 웹 도구.
세팅안을 한 번 입력하면 추적 URL을 자동으로 붙여 ① API 연결 매체는 바로 등록하고 ② 나머지 매체는 세팅 시트(파일)로 내보낸다.
작성: 마케팅1팀 형지수 과장 · 1차 구현 2026-12-09(claude.ai 세션) · 이 문서는 Claude Code 이관용 브리프
저장소 `jisooh-ai/ks-ad-setup` · 배포 https://ks-ad-setup.vercel.app/ (Vercel 팀 KS AUTOPLAN_MKT)

## 먼저 읽을 것 (작업 전 학습 순서)
1. `README.md` — 지원 범위, 안전장치, 환경 변수, 첫 실행 확인 항목
2. `public/core.js` — 업무 규칙이 모인 곳(매체 정의 `MEDIA`, 추적 URL 규칙 `DEFAULT_RULES`, 세팅안 → 실행 단계 `buildSteps`)
3. `lib/ops.js` → `lib/media/naver.js` · `kakao.js` · `meta.js` — 매체에 보내는 요청
4. `api/run.js` — 단계 1개 실행, 미리보기(dry)·실행 권한 처리
5. `test/run.test.js` — 현재 보장되는 동작 20개 (`npm test`)
6. 참고 저장소 `jisooh-ai/ks-inflow-db`(인입 DB 원장) — 로그인·IP 제한·환경 변수 이름·매체 API 호출 규칙의 원본. `lib/auth.js`(서명 키 시드만 다름)·`lib/ipguard.js`·`middleware.js`는 원장과 같음
   - 원장은 CRM 인입 건의 매체를 **utm_source(+카카오·구글은 utm_medium)로 판정**한다(`public/compute.js`의 `DEFAULT_UTM`). 이 도구가 만드는 utm_source는 그 표에 있는 값만 쓴다.

읽은 뒤 코드를 고치기 전에, 아래 '현재 상태'와 '미확정 사항'을 사용자에게 요약해 확인받는다.

## 작업 규칙
- 모든 답변·설명·UI 문구·커밋 메시지 설명은 **한국어**.
- **사용자가 주지 않은 업무 규칙(명명 규칙, 매칭 규칙, 기본 입찰가·예산, 타겟 등)을 임의로 정해 구현하지 않는다. 먼저 묻는다.**
- 비밀 키(매체 API 키·토큰, Supabase service role key, Mattermost 웹훅)는 **Vercel 환경 변수와 로컬 `.env`에만**. 코드·커밋·채팅에 넣지 않는다. `.env`는 `.gitignore`에 넣는다.
- 알림 메일 수신 주소가 필요한 스크립트는 `jisoo.h@ksautoplan.com`, `rlaeogns90@gmail.com` 두 개를 기본값으로.
- 달러 금액을 쓸 때는 원화 환산을 함께 표기.
- 로고는 `public/logo.png`(KS오토플랜 CI 가로형 Black).
- 실제 광고계정에 쓰는 작업은 아래 '실계정 검증 규칙'을 반드시 따른다.

## 스택 (기존 사내 도구와 동일)
- 화면: Vercel 배포, 정적 HTML/JS(`public/`) + `api/` 서버리스 함수. 빌드 단계·외부 npm 의존성 없음(Node 18+ 내장 fetch).
- 로그인: 팀 공용 코드 + 이름(`TEAM_PASSWORD`, `TEAM_USERS`, `AUTH_SECRET`), 접속 IP 제한(`ALLOWED_IPS`, `middleware.js`). `lib/auth.js`·`lib/ipguard.js`는 원장에서 가져온 것(쿠키 이름만 `ks_adsetup`).
- 엑셀 쓰기: SheetJS(cdnjs), 브라우저에서.
- 기록: 마케팅 OS Supabase 프로젝트에 `as_` 접두어 테이블(`supabase/schema.sql`의 `as_setup_log`). 새 프로젝트를 만들지 않는다.
- 알림: Mattermost 웹훅(`MATTERMOST_WEBHOOK_URL`).

## 확정된 결정 사항 (변경 금지, 바꾸려면 사용자 확인)
| 항목 | 결정 |
|---|---|
| 대상 매체 | 네이버 파워링크, 메타, 네이버 GFA, 구글 애즈·카카오 등 전체(단계적) |
| 자동화 범위 | 캠페인·그룹·소재 생성 / 키워드 대량 등록·입찰 / 예산·일정·ON·OFF / UTM·추적 URL 자동 부착 |
| 결과물 | 바로 동작하는 도구(문서·제안서가 아님) |
| API 권한 | 매체마다 다름 → 권한 있는 매체는 API, 없는 매체는 파일 내보내기 |
| 실행 방식 | 화면이 실행 단계를 하나씩 서버에 요청(Vercel 60초 제한 회피, 키워드는 100개 묶음) |
| 메타 광고세트·광고 | 타겟·픽셀·최적화를 새로 정하지 않고 **기존(템플릿) 광고세트·광고를 복제**한 뒤 이름·예산·일정만 변경 |
| 추적 URL 기본 규칙 | **UTM 빌더 규칙은 따르지 않음**(2026-12-09), `md`·`mdc` 없음. **utm_source=광고매체 · utm_medium=노출지면 · utm_campaign=캠페인 ID · utm_content=소재(광고) ID · utm_term=그룹 ID**(2026-12-10). **검색광고는 소재 = 개별 키워드 → utm_content=키워드**. utm 세부는 나중에 고쳐도 됨 — **세팅 자동화 구현을 최우선으로 신속하게**(사용자 지시 2026-12-10). 매체별 넣는 방법은 README '추적 URL 규칙' |
| 브랜드 목록 | 한국, 무보증, 캐피탈, KS오토플랜, 저신용, 차끗, 화물다이렉트플랜, 차올라 |

## 안전장치 (약화 금지)
| 장치 | 구현 위치 |
|---|---|
| `SETUP_LIVE=1` 전에는 매체에 아무것도 보내지 않음(미리보기 전용) | `api/run.js`, `lib/ops.js liveOn` |
| 미리보기(dry)는 쓰기·조회 모두 실제 호출 없음 | `lib/http.js send` |
| OFF로 생성: 새로 만드는 가장 윗단계만 OFF | `public/core.js buildSteps` |
| 실행 확인 창(체크 후 실행) | `public/app.js askLive` |
| 실행 권한 `SETUP_ADMINS`, 허용 계정 `SETUP_ACCOUNTS`, 일예산 상한 `SETUP_MAX_DAILY_BUDGET` | `lib/ops.js` |
| 작업 이름은 등록부에 있는 것만 실행, ID 형식 검사 | `lib/ops.js runStep`, 각 매체 모듈 |
| 실패 단계 자동 재시도 없음(중복 등록 방지) | `public/app.js run` |
| 실행 기록(요청·응답·실행자) | `lib/log.js` → `as_setup_log` |

## 현재 상태 (2026-12-09)
- 1차 코드 완성, **실제 광고계정에는 한 번도 연결하지 않음**. 매체 API 흉내 서버(`test/mock-media.js`)로만 검증.
- `npm test` 20개 통과.
- GitHub 저장소 생성·Vercel 배포 완료. **미리보기 전용으로 공개 중**:
  - 로그인 꺼짐(`TEAM_PASSWORD`·`TEAM_USERS` 미설정) — 로그인 기능은 추후에 붙이기로 함(사용자 결정). 붙일 때 환경 변수만 넣고 Redeploy, 로그인이 꺼져 있을 때도 보이는 '로그아웃' 버튼 정리
  - `ALLOWED_IPS=*` (접속 IP 제한 없음)
  - `SETUP_LIVE`·매체 API 키·Supabase·Mattermost 미설정
- **로그인 꺼짐 잠금(구현, 2026-12-10):** 로그인이 꺼진 배포에서는 실제 등록·매체 조회를 서버가 거부(`lib/ops.js openLocked`). 예외는 로컬 `node test/dev-server.js`(`SETUP_LOCAL=1`, `.env` 자동 로드, 양식 `.env.example`). 그래도 로그인 켜기 전에는 Vercel에 매체 키를 넣지 않는다.

### 실계정 검증 전에 정할 점 (코드 읽으며 발견, 미수정)
1. ~~메타 CBO·광고세트 예산 동시 입력~~ → `validate`에서 거부(2026-12-10)
2. 메타 `setUrlTags`는 새 소재를 만들어 광고에 연결 → 광고 재검수 가능성. 화면 안내 없음
3. 카카오 키워드광고 OFF 키워드 추가는 20개씩 나눔(60초 제한 회피). 생성 요청에 OFF를 바로 넣을 수 있는지는 실계정에서 확인

### 매체별 지원 범위
| 매체(코드) | 구조 생성 | 키워드 등록·입찰 | 예산·ON/OFF | 추적 URL |
|---|---|---|---|---|
| 네이버 파워링크 `naver_powerlink` | API(캠페인·광고그룹·TEXT_45 소재) | API | API | 키워드·소재 URL 자동 |
| 카카오 키워드광고 `kakao_keyword` | API(캠페인·광고그룹) | API | API | 키워드 랜딩 URL 자동 |
| 메타 `meta` | API(캠페인 생성, 광고세트·광고 복제) | — | API | 매개변수 생성, 복제 광고 자동 입력(베타) |
| 카카오모먼트 `kakao_moment` | 세팅 시트 | — | API | URL 생성 |
| 구글 애즈 `google_ads` | 에디터 CSV | CSV | — | 최종 URL 접미사 |
| GFA `naver_gfa` · 틱톡 · 당근 · 친구톡 | 세팅 시트 | — | — | URL·매개변수 |

- 일정: 네이버 캠페인 기간, 메타 광고세트 시작·종료만 반영. 카카오 키워드광고 일정은 미구현.

## 미확정 사항 (사용자 답변 대기 — 임의로 정하지 말 것)
1. ~~매체 코드가 UTM 빌더 `MEDIA` 코드와 같은지~~ → UTM 빌더 규칙은 무시하기로 함. 매체 코드(utm_source)는 원장 utm 판정표에 있는 값 유지.
2. ~~utm 값 규칙~~ → 2026-12-10 확정(캠페인 ID·소재 ID·그룹 ID, 위 '확정된 결정 사항').
3. ~~검색광고 소재 ID~~ → 개별 키워드(utm_content=키워드, 2026-12-10). 키워드 텍스트인지 키워드 ID인지는 utm 정리 때 재확인.
4. 카카오모먼트·GFA·당근·친구톡에 ID 자동 변수가 있는지(있으면 세팅 시트 수작업이 없어짐). 카카오모먼트 utm_medium `{placement_id}`도 1차 구현 때 추정값이라 확인 필요.
5. 틱톡 자동 변수(`__CID__`=광고 ID, `__AID__`=광고그룹 ID)는 실제 랜딩에서 한 번 확인.

## 실계정 검증 규칙
1. 로컬 `.env`에 키를 넣고 `node test/dev-server.js`로 실행. `SETUP_ACCOUNTS`에 **테스트 계정 하나만** 넣는다.
2. 먼저 '보낼 요청 확인'(dry)으로 요청 본문을 사용자에게 보여 준다.
3. 실제 호출은 **사용자가 그 계정·그 작업을 승인한 뒤에만**. 키워드 2~3개짜리를 **OFF로 생성** → 매체 화면 확인 → 삭제.
4. 운영 중인 캠페인의 ON/OFF·예산 변경은 테스트 대상으로 쓰지 않는다.
5. 매체 응답이 문서와 다르면 추측으로 고치지 말고 응답 원문을 보고 수정, `test/mock-media.js`와 테스트도 같이 맞춘다.

### 매체별 확인 항목
| 매체 | 근거가 확실한 것 | 실계정에서 확인할 것 |
|---|---|---|
| 네이버 | 공식 샘플(github.com/naver/searchad-apidoc): 광고그룹·키워드·소재 생성, `PUT ?fields=userLock`, HMAC 서명(쿼리 제외 경로) | 캠페인 생성 `POST /ncc/campaigns`, 일예산 변경 `fields=budget`, 캠페인 기간 날짜 형식, 키워드 묶음 상한(100 가정) |
| 카카오 키워드광고 | 카카오 디벨로퍼스 문서: 캠페인·광고그룹·키워드(`/keywords/individual`) 생성, onOff·dailyBudget PATCH | 비즈채널 목록 조회 경로, 호출 제한, 중복 키워드 응답 형태 |
| 카카오모먼트 | 문서: `PUT /openapi/v4/{campaigns,adGroups}/onOff`, `dailyBudgetAmount` | 모먼트 API 권한 승인 여부, 변경 제한(캠페인 5초·그룹 1초에 1회로 구현) |
| 메타 | Marketing API: 캠페인 생성, `/{id}/copies`, status·daily_budget 수정 | `META_API_VERSION`(기본 v25.0) 유효성, `is_adset_budget_sharing_enabled`, 복제 응답의 ID 필드명, url_tags 자동 입력(소재 형식별 실패 가능) |

## 사용자에게 받아야 할 것
- [ ] 미확정 사항 4·5 답변 (급하지 않음)
- [x] GitHub 저장소 `ks-ad-setup` · Vercel 프로젝트 (2026-12-09)
- [ ] 로그인 기능 붙일 시점(`TEAM_PASSWORD`·`TEAM_USERS`·`AUTH_SECRET`) — 실계정 검증 전 필수
- [ ] 네이버 검색광고 API 키(원장 것 재사용 가능) + 테스트할 CUSTOMER_ID
- [ ] 카카오 비즈니스 토큰(원장 '카카오 연결' 발급분) + 광고계정 ID, 모먼트 API 권한 상태
- [ ] 메타 시스템 사용자 토큰 — **`ads_management` 권한**(원장 토큰은 `ads_read`라 불가). 대행 계정이면 대행사에 요청
- [ ] 메타 복제 원본으로 쓸 템플릿 광고세트·광고 ID
- [ ] 실행 권한을 줄 사람 목록(`SETUP_ADMINS`), 허용 광고계정 목록(`SETUP_ACCOUNTS`), 일예산 상한 여부
- [ ] Supabase URL·service role key(Vercel에 직접 입력), `schema.sql` 실행
- [ ] 네이버 검색광고 대량등록 양식 파일(파일 내보내기를 그 양식에 맞추려면)

## 단계 (제안 — 일정은 사용자와 정한다)
| 단계 | 내용 | 완료 기준 |
|---|---|---|
| 1 | 저장소·Vercel 배포, 미리보기 전용으로 공개 | 팀원이 세팅 시트 내보내기 사용 가능 — **배포 완료(2026-12-09)**, .xlsx 내려받기 사용자 확인 대기 |
| 2 | 네이버 파워링크 실계정 검증 | 테스트 계정에 OFF 생성 → 확인 → 삭제 성공, 확인 항목 반영 |
| 3 | 카카오 키워드광고·모먼트 검증 | 같은 기준 |
| 4 | 메타 검증(토큰 재발급 후) | 캠페인 생성·광고세트 복제·url_tags 동작 확인 |
| 5 | 운영 전환 | `SETUP_ADMINS`·`SETUP_ACCOUNTS` 확정, 플랫폼 허브에 버튼 추가 |
| 후속 | 구글 애즈 API, GFA API(승인 후), 키워드 플랫폼·UTM 빌더 원장 연결, 등록 ID를 `dim_ad_creative`에 적재 | 사용자와 우선순위 결정 |

## 폴더 구조
```
ks-ad-setup/
├─ public/   index.html · app.js(화면 동작) · core.js(추적 URL·단계 계산, 화면·테스트 공용) · logo.png
├─ api/      login.js · status.js · lookup.js(매체 구조 조회) · run.js(단계 1개 실행) · _util.js
├─ lib/      ops.js(작업 등록부·안전장치) · http.js · log.js · auth.js · ipguard.js
│  └─ media/ naver.js · kakao.js(키워드광고·모먼트) · meta.js
├─ supabase/ schema.sql
├─ test/     run.test.js · mock-media.js · dev-server.js
├─ middleware.js · vercel.json · package.json · README.md · CLAUDE.md(이 문서)
```

## 관련 프로젝트 문서 (claude.ai '마케팅' 프로젝트)
- `claude/광고세팅자동화_설치운영가이드.md` (= README)
- `claude/UTM빌더_설치운영가이드.md` — 추적 URL 규칙의 원본
- `claude/소재ID_매칭구조_구축기록_2026-11-20.md` — CRM 실제 인입 UTM 구조
- `claude/키워드플랫폼_ClaudeCode_이관브리프_CLAUDE.md` — 키워드 조합 결과를 이 도구로 넘기는 후속 연결 대상
- `claude/마케팅데이터플랫폼_연동구조_2026-11-02.md` — 전체 연동 구조
