# 설계: 공정한 온라인 퀴즈 대회 웹 앱

- 작성일: 2026-12-02
- 근거: `docs/PRD.md`(커밋 `4b80fac`), 공고 `docs/final-notice-261126.md`(커밋 `0e8824d`)
- 12/4 보완 공고 `docs/final-notice-261204.md`(커밋 `ed2f344`)를 반영함(2026-12-06): 7.4항, 8장
- 「(정함)」 표시: 공고와 PRD가 정하지 않아 설계에서 정한 것. 바꾸려면 이 문서를 고침

## 1. 접근 제한 방식

### 1.1 고려한 방식

| 방식 | 내용 | 장점 | 단점 |
|---|---|---|---|
| A. 강의 7장 방식만 | 서버 코드가 규칙을 검사하고 DB를 읽고 씀 | 규칙이 서버 코드 한곳에 모여 읽기 쉬움 | DB에서 RLS를 켜지 않으면 publishable 키로 테이블을 그대로 읽고 쓸 수 있음 |
| B. 강의 8장 방식만 | 브라우저가 DB에 직접 요청하고 RLS 정책이 규칙을 막음 | 서버 코드가 적음 | 정답 열 숨기기, 5분 제한, 점수 계산을 모두 SQL로 써야 함. 정책 하나만 틀려도 허점이 됨 |
| C. 둘 다 | 규칙 검사는 서버 코드, DB는 RLS와 권한 회수로 브라우저 쪽 직접 접근을 모두 거절 | 직접 요청을 DB가 막고, 규칙은 읽기 쉬운 코드에 있음 | 서버 코드와 DB 설정을 둘 다 확인해야 함 |

### 1.2 고른 방식: C (2가지를 함께 씀)

- 까닭
  - 채점에서는 publishable 키로 DB에 직접 요청을 보낼 수 있음(공고 4.1절 3번, 3.1.1 허점 점검)
  - A만 쓰면 이 요청을 막지 못하고, B만 쓰면 규칙을 SQL로 모두 옮겨야 해 틀리기 쉬움
- 원칙
  1. 브라우저는 Supabase DB에 직접 요청하지 않음. 모든 읽기와 쓰기는 Next.js 서버(서버 컴포넌트, 서버 액션, 라우트 핸들러)를 거침
  2. 서버는 요청마다 로그인한 사용자, 역할, 소유자, 시각을 검사한 뒤 secret 키로 DB를 읽고 씀
  3. DB의 `qz_` 테이블은 모두 RLS를 켜고 정책을 하나도 두지 않음. 또 `anon`과 `authenticated` 역할의 테이블 권한을 모두 회수함. 그래서 publishable 키나 로그인 토큰으로 오는 직접 요청은 모두 거절됨
  4. 서버 코드의 실수에 대비해, 꼭 지켜야 할 규칙은 DB 제약과 트리거로 한 번 더 막음(5장)
  5. 서버는 정해진 화면에 필요한 열만 골라 보냄. 정답, 자료, 근거는 보낼 자격이 있을 때만 보냄(6장)

### 1.3 강의 8장(8.4~8.5절)과 비교

- 2026-12-03 클로드가 강의 노트 8.4~8.5절을 읽고 정리함. 이 비교로 바꾼 설계는 없음
- 강의 8장 앱과 우리 앱의 차이
  - 강의 앱: 브라우저가 publishable 키로 DB에 직접 요청하고, RLS 정책(`user_id = auth.uid()`)이 사용자마다 다룰 수 있는 행을 정함
    - 실습에서는 정책이 막는 것을 보려고 `anon`, `authenticated`의 테이블 권한을 회수하지 않음(8.5.3.1목)
  - 우리 앱: 브라우저가 DB에 직접 요청하지 않으므로 RLS 정책을 하나도 두지 않고(모두 거절), 테이블 권한도 회수함
    - 직접 요청은 첫 단계(테이블 권한)에서 42501로 막힘(PLAN Task 4 Step 3에서 확인)
- 「누구인가」를 정하는 곳
  - 서버는 secret 키로 DB에 접속하므로 DB 안의 `auth.uid()`는 비어 있음
  - 그래서 사용자 ID는 서버가 `getUser()`로 알아내 넣고, 양식 값으로 받지 않음
  - 트리거는 그 ID의 역할(`qz_profiles.role`)과 대회, 응시 상태를 검사함(5장)
- 역할(8.5.4항): 처음 정한 뒤에는 브라우저가 바꿀 수 없어야 함
  - 서버의 `createProfile`이 두 번째 선택을 막고, 트리거 T1이 `role` 변경과 프로필 삭제를 막음
- secret 키와 Supabase MCP는 RLS를 거치지 않음(8.5.1항)
  - 거절 확인은 publishable 키나 로그인 토큰으로만 함(시험 계획 2장)
- 보고서와 README의 접근 제한 방식은 「2가지 방식을 함께 씀」으로 적음. RLS를 정책 없이 「모두 거절」로 쓴 점을 함께 밝힘

## 2. 기술 구성

| 부분 | 쓰는 것 |
|---|---|
| 웹 앱 | Next.js(App Router, TypeScript) |
| 배포 | Vercel(기본 브랜치 `main` → Production) |
| 로그인 | Supabase Auth: 깃허브 로그인, 이메일·비밀번호 로그인 |
| 세션 | `@supabase/ssr`로 쿠키에 세션을 둠. 쿠키는 HttpOnly, 배포에서는 Secure(`lib/server/auth-cookie.ts`, 12/7) |
| 보안 머리글 | `next.config.ts`: `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`(12/7) |
| DB | Supabase Postgres(`qz_` 테이블) |
| AI | 오픈라우터 채팅 API를 서버에서 호출(강의 6장 방식) |
| 단위 시험 | Vitest(규칙 함수) |
| 화면 시험 | Playwright MCP(배포 앱) |

- (정함) Next.js와 `@supabase/ssr`의 정확한 사용법(세션 갱신 파일 이름 등)은 판마다 달라서, 구현할 때 공식 문서(Context7 MCP)로 확인함

### 2.1 환경 변수

| 이름 | 어디에 | 브라우저로 가도 되나 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local`, Vercel | 됨 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local`, Vercel | 됨(그래도 브라우저 코드에서는 쓰지 않음) |
| `SUPABASE_SECRET_KEY` | `.env.local`, Vercel | 안 됨 |
| `OPENROUTER_API_KEY` | `.env.local`, Vercel | 안 됨 |
| `OPENROUTER_MODEL` | `.env.local`, Vercel | 안 됨 |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Vercel이 자동으로 넣음 | 됨 |

- DB 비밀번호는 앱에서 쓰지 않음
- secret 키와 오픈라우터 키를 읽는 파일은 맨 위에 `import 'server-only'`를 두어, 실수로 브라우저 코드에 들어가면 빌드가 실패하게 함

## 3. 로그인과 역할

- 깃허브 로그인
  1. `login-github`를 누르면 서버 액션이 Supabase의 깃허브 로그인 주소를 받아 그리로 보냄
  2. 깃허브 인증 뒤 Supabase가 `/auth/callback`으로 돌려보냄
  3. `/auth/callback`이 코드를 세션으로 바꾸고 첫 화면으로 보냄
- 이메일·비밀번호 로그인: `/login`의 양식을 서버 액션이 처리함
- 가입 화면은 두지 않음. 채점용 계정 5개는 Supabase 대시보드에서 「Auto Confirm」으로 만듦(가입 확인 메일 없이 로그인됨)
- (정함) Supabase의 「Confirm email」은 켜 둠. 그러면 publishable 키로 이메일 가입을 직접 시도해도 메일 확인 없이는 로그인할 수 없음
- 서버에서 사용자를 알아낼 때는 `supabase.auth.getUser()`를 씀
  - `getSession()`은 쿠키를 그대로 믿으므로 권한 판단에 쓰지 않음
- 역할은 `qz_profiles.role`에서만 읽음
  - Supabase의 `user_metadata`는 사용자가 직접 바꿀 수 있으므로 역할 판단에 쓰지 않음
- 역할 선택(S3, `/onboarding`)
  - 로그인했지만 `qz_profiles` 행이 없으면 어느 화면에서든 `/onboarding`으로 보냄
  - 역할(출제자/응시자)과 표시 이름(1~20자)을 받아 `qz_profiles`에 넣음. 깃허브 사용자는 깃허브 아이디를 기본값으로 채워 둠
  - 이미 행이 있으면 넣지 않고 「막힘」을 보임(기본 키 충돌로도 막힘)

## 4. DB 구조

2.7.3항의 테이블과 열 이름은 그대로 두고, 필요한 열을 더함. 더한 열은 `README.md`에도 적음(공고 2.7.2)

### 4.1 테이블

`qz_profiles`

| 열 | 형 | 설명 |
|---|---|---|
| `user_id` | uuid, 기본 키, `auth.users(id)` 참조 | 로그인한 사용자 |
| `display_name` | text, 1~20자 | 순위표에 보이는 이름 |
| `role` | text, `setter` 또는 `player` | 역할 |
| `created_at` | timestamptz | (더함) |

`qz_contests`

| 열 | 형 | 설명 |
|---|---|---|
| `id` | uuid, 기본 키 | |
| `setter_id` | uuid, `qz_profiles(user_id)` 참조 | 개최한 출제자 |
| `title` | text, 1~100자 | |
| `starts_at`, `ends_at` | timestamptz | 저장은 UTC, 화면은 한국 시각 |
| `source_text` | text, 0~20000자 | (더함) 대회의 자료 |
| `source_origin` | text, 0~500자 | (더함) 자료를 어디서 가져왔는지. AI 초안의 근거 출처로 씀 |
| `created_at` | timestamptz | (더함) |

- 제약: `ends_at - starts_at`이 6분 이상 24시간 이하

`qz_questions`

| 열 | 형 | 설명 |
|---|---|---|
| `id` | uuid, 기본 키 | |
| `contest_id` | uuid, `qz_contests(id)` 참조 | |
| `body` | text, 1~1000자 | |
| `choices` | text[], 꼭 4개 | 출제자가 넣은 순서 |
| `correct_choice` | smallint, 1~4 | 섞기 전 번호 |
| `approved` | boolean, 기본 false | |
| `criterion` | text | (더함) 판단 기준 |
| `evidence` | text | (더함) 근거 문장 |
| `evidence_source` | text | (더함) 근거의 출처 |
| `origin` | text, `manual` 또는 `ai` | (더함) 손으로 넣었는지 AI가 만들었는지 |
| `created_at` | timestamptz | (더함) |

`qz_attempts`

| 열 | 형 | 설명 |
|---|---|---|
| `id` | uuid, 기본 키 | |
| `contest_id` | uuid | |
| `player_id` | uuid, `qz_profiles(user_id)` 참조 | |
| `started_at` | timestamptz | DB 시각(`now()`)으로만 정함 |
| `submitted_at` | timestamptz, 비어 있을 수 있음 | 비어 있으면 미제출 |
| `score` | integer, 비어 있을 수 있음 | 제출할 때 DB 함수가 계산 |
| `is_late` | boolean, 비어 있을 수 있음 | (더함) 지각 제출 여부 |
| `leave_count` | integer, 기본 0, 0 이상 | (더함) 응시 화면을 벗어난 횟수 |
| `layout` | jsonb | (더함) 이 응시의 문항 순서와 문항별 선택지 순서 |

- 제약: `(contest_id, player_id)` 유일 → 한 대회에 한 번만 응시(R-42)

`qz_responses`

| 열 | 형 | 설명 |
|---|---|---|
| `attempt_id` | uuid, `qz_attempts(id)` 참조 | |
| `question_id` | uuid, `qz_questions(id)` 참조 | |
| `choice` | smallint, 1~4 | 섞기 전 번호 |

- 기본 키: `(attempt_id, question_id)`

### 4.2 관계

```
auth.users 1 ── 1 qz_profiles
qz_profiles(setter) 1 ── N qz_contests 1 ── N qz_questions
qz_profiles(player) 1 ── N qz_attempts N ── 1 qz_contests
qz_attempts 1 ── N qz_responses N ── 1 qz_questions
```

## 5. DB가 한 번 더 막는 것(트리거와 함수)

서버 코드가 먼저 검사하지만, 아래는 DB도 거절함. 트리거는 secret 키로 오는 요청에도 적용됨

| 이름 | 언제 | 막는 것 | 관련 |
|---|---|---|---|
| T1 | `qz_profiles` 수정·삭제 | `role`, `user_id`를 바꾸는 것. (더함) 행을 지우는 것(지우고 다시 넣어 역할을 바꾸는 것을 막음) | R-04, R-68 |
| T2 | `qz_contests` 추가 | 개최자가 `setter`가 아니거나, 시작 시각이 지금 이전인 것 | R-10, R-11 |
| T3 | `qz_contests` 수정·삭제 | 시작 시각이 지난 대회를 바꾸거나 지우는 것. (더함) 시작 전이라도 개최자를 바꾸거나 시작 시각을 지금 이전으로 옮기는 것 | R-27 |
| T4 | `qz_questions` 추가·수정·삭제 | 그 대회의 시작 시각이 지난 뒤의 모든 변경. (더함) 승인한 채로 넣는 것, 문항을 다른 대회로 옮기는 것 | R-23, R-27 |
| T5 | `qz_attempts` 추가 | 응시자가 `player`가 아니거나, 진행 중이 아니거나, 승인한 문항이 5~20개가 아닌 것. `started_at`은 `now()`로 덮어씀. (더함) `layout`이 그 대회의 승인 문항을 한 번씩 담지 않거나 선택지 순서가 1~4의 순열이 아닌 것 | R-06, R-40, R-41, R-44, R-45 |
| T6 | `qz_attempts` 수정·삭제 | 제출한 응시의 모든 변경, `started_at`·`player_id`·`contest_id`·`layout` 변경, `leave_count` 감소. (더함) 응시 행 삭제(지우고 다시 응시하는 것을 막음), 제출 함수 밖에서 `submitted_at`·`score`·`is_late`를 채우는 것 | R-42, R-49, R-53, R-68 |
| T7 | `qz_responses` 추가·수정·삭제 | 제출한 응시의 답안 변경. (더함) 그 응시의 `layout`에 없는 문항에 답을 넣는 것 | R-49 |
| T8 | `qz_questions` 추가·수정 | (더함) `approved = true`인 문항이 승인 조건(7.2항)을 어기는 것. 서버의 `checkApprovable`과 같은 조건을 DB가 한 번 더 검사함 | R-25 |

DB 함수(서버만 부름)

- `qz_submit_attempt(attempt_id, player_id, answers)`
  - 한 트랜잭션 안에서 아래를 처리함
    1. 응시 행을 잠금
    2. 주인과 미제출을 확인
    3. 답안 저장(그 대회의 승인 문항만, 1~4만)
    4. `submitted_at = now()`
    5. 지각 판정(`now() - started_at > 5분`)
    6. 점수 계산(지각이면 0)
  - 점수와 지각 여부를 돌려줌
- `qz_increment_leave(attempt_id, player_id)`: 주인이고 미제출일 때만 `leave_count`를 1 늘리고 새 값을 돌려줌
- 두 함수 모두 실행 권한을 `public`, `anon`, `authenticated`에서 회수하고 `service_role`에만 줌
  - 회수하지 않으면 publishable 키로 이 함수를 직접 불러 남의 응시를 제출할 수 있음
- 함수에는 `set search_path = ''`를 둠

DB 권한

- `qz_` 테이블 5개: RLS 켬, 정책 없음, `anon`과 `authenticated`의 테이블 권한 모두 회수
- `service_role`에는 `select`, `insert`, `update`, `delete`만 명시적으로 줌
  - 프로젝트에서 「Grant API access to new tables automatically」를 껐기 때문에, 주지 않으면 서버도 읽고 쓸 수 없음(PLAN Task 0 Step 3)
- `public` 스키마에 뷰를 만들지 않음. 뷰는 RLS를 건너뛸 수 있고 기본으로 `anon`에게 열림
- 마감 판의 정의는 `db/schema.sql`로 내보냄(공고 2.7.2)

## 6. 누구에게 무엇을 보내는가

서버가 화면을 만들 때 보내는 열을 아래로 제한함. 표에 없는 열은 보내지 않음

| 데이터 | 외부인 | 응시자 | 다른 출제자 | 그 대회의 출제자 |
|---|---|---|---|---|
| 대회 이름, 시작·종료 시각 | 보냄 | 보냄 | 보냄 | 보냄 |
| 자료, 자료 출처 | 안 보냄 | 안 보냄 | 안 보냄 | 보냄 |
| 문항 본문, 선택지 | 안 보냄 | 자기 응시를 시작한 뒤, 자기 `layout` 순서로만 | 안 보냄 | 보냄 |
| 정답 번호 | 안 보냄 | 정답 공개 시각 뒤, 자기 답안 화면에서만 | 안 보냄 | 보냄 |
| 판단 기준, 근거, 근거 출처, 초안 | 안 보냄 | 안 보냄 | 안 보냄 | 보냄 |
| 답안 | 안 보냄 | 자기 것만 | 안 보냄 | 안 보냄 |
| 점수 | 순위표로만 | 자기 것, 순위표 | 순위표로만 | 순위표로만 |
| 응시 목록과 `leave-count` | 안 보냄 | 자기 횟수만(응시 화면) | 안 보냄 | 보냄 |
| 이메일 | 안 보냄 | 안 보냄 | 안 보냄 | 안 보냄 |

- 응시 화면의 선택지는 화면에 보이는 자리 번호(1~4)로만 다룸
  - 브라우저가 보낸 자리 번호는 서버가 `layout`으로 섞기 전 번호로 바꿔 저장함
- 서버 액션은 누구나 직접 부를 수 있는 공개 주소임
  - 그래서 액션마다 처음에 로그인, 역할, 소유자를 다시 검사함
  - 화면에서 넘어온 `contestId`, `attemptId`를 믿지 않고 DB에서 주인을 확인함
- 화면은 요청마다 새로 만듦(캐시하지 않음). 순위표와 응시 상태가 늦게 바뀌지 않게 함

## 7. 기능별 처리

### 7.1 시각

- 시각 칸은 `<input type="datetime-local">`을 씀
- 서버는 받은 값을 아래처럼 해석함
  - `2026-12-15T09:00`처럼 오프셋이 없으면 한국 시각으로 보고 `+09:00`을 붙여 해석함
  - `2026-12-15T09:00:00+09:00`처럼 오프셋이 있으면 그대로 해석함
  - 둘 다 아니면 「막힘」
- 화면에 보이는 시각은 모두 `Asia/Seoul`로 바꿔 보임
- 시간 판정(응시 시작, 지각, 시작 뒤 잠금)은 DB의 `now()`가 최종 기준임
  - 서버 코드도 같은 검사를 먼저 해 안내 문구를 보임
- 정답 공개 시각은 `ends_at + 5분`임

### 7.2 문항 승인 조건 검사

- 순수 함수 `checkApprovable(question, sourceText)`가 어긴 조건의 목록을 돌려줌. Vitest로 시험함
- 비교하기 전에 줄바꿈을 `\n`으로 맞추고, 앞뒤 공백을 뺌
- 조건
  1. 본문이나 선택지에 「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」가 있으면 `criterion`이 비어 있지 않음
  2. `evidence`가 비어 있지 않고, 그 대회의 `source_text` 안에 글자 그대로 들어 있음
  3. `evidence_source`가 비어 있지 않음
  4. 선택지 4개가 서로 다름(앞뒤 공백을 뺀 뒤 비교)
- 저장(`question-save`)은 구조만 검사하고 초안으로 저장함
  - 구조: 본문, 선택지 4개, 정답 1~4
- 승인 조건은 `question-approve`를 누를 때 검사함. 어기면 `result`에 「막힘: (어긴 조건)」을 보이고 승인하지 않음

### 7.3 AI 문항 초안

- `ai-draft`를 누르면 서버 액션이 아래를 차례로 함
  1. 그 대회의 출제자이고 시작 전인지 검사
  2. `source-text`의 현재 값을 그 대회의 자료로 저장
  3. 오픈라우터를 부름
- 오픈라우터에는 자료를 주고, 문항 3개를 JSON으로 요청함
  - 받는 것: 본문, 선택지 4개, 정답 번호, 판단 기준, 근거 문장
  - 근거 문장은 자료에서 그대로 옮기라고 요구함
- 받은 결과를 구조 검사한 뒤 초안(`origin = 'ai'`)으로 저장함
  - 근거 출처는 대회의 `source_origin`을 넣음
  - 승인 조건은 손으로 넣은 문항과 똑같이 승인할 때 검사함
- 실패하면 `result`에 「실패: (까닭) 아래 칸에 문항을 직접 넣어 주세요」를 보이고 저장하지 않음
  - 실패: 키 없음, 시간 초과(20초), 오류 응답, JSON이 아님, 구조가 틀림
- 남용 막기
  - 출제자만, 시작 전만 부를 수 있음
  - 자료는 20000자까지만 받음

### 7.4 응시

- 시작(`start-attempt`)
  - 서버 액션이 검사함: 응시자인지, 진행 중인지, 승인 문항이 5~20개인지, 이미 응시했는지
  - 검사를 통과하면 `layout`을 만들어 `qz_attempts`에 넣음
  - `layout`은 `crypto`의 난수로 문항 순서와 선택지 순서를 섞어 만듦
  - 이미 응시가 있으면 새로 만들지 않고, 미제출이면 응시 화면으로, 제출했으면 「막힘: 이미 응시함」
- 이어 풀기
  - 대회 화면은 미제출 응시가 있으면 `start-attempt` 대신 「이어 풀기」 단추를 보임
    - 이 단추에는 `data-testid`를 붙이지 않음. 공고 2.6절 목록에 없는 이름은 2.6.11 점검 코드의 ② 줄(오타 의심)에 걸림(12/6 고침)
  - 응시 화면은 미제출 응시가 있으면 제한 시간이나 종료 시각이 지났어도 문항과 선택지를 보임. 다른 화면으로 보내지 않음(2.2절 5번, 12/4 보완)
  - 응시 화면은 들어올 때마다 DB의 응시와 `layout`을 읽어 같은 순서로 보임
- 응시 화면 구성(2.6.6, 12/4 보완)
  - 그 응시의 문항 전체를 `layout` 순서대로 1개 화면에 보임. 「다음」 단추를 두지 않음
  - 문항마다 `attempt-question` 요소 1개를 두고, 그 문항의 `answer-choice` 4개를 그 요소 안에 둠(예: `<li data-testid="attempt-question">` 안의 라디오 4개)
- 답을 고르면 그때마다 서버에 저장함(미제출일 때만). 새로 고침해도 고른 답이 남음
  - 제한 시간이 지난 뒤에도 미제출이면 저장함. 시간으로 막지 않음(DB의 T7도 제출했는지만 봄)
- 남은 시간
  - 서버가 `started_at`과 서버 현재 시각을 같이 보내고, 브라우저는 그 차이로 남은 시간을 셈
  - 0이 되면 「제한 시간이 지났습니다. 지금 제출하면 지각(0점)입니다」를 보임
  - 문항, 선택지, 제출 단추는 그대로 두고 계속 고르고 낼 수 있음(R-47, 12/4 보완)
  - 자동 제출은 하지 않음
- 제출(`submit-answers`)
  - 고른 답 전체를 보내고, 서버 액션이 `qz_submit_attempt`를 부름
  - `result`는 「제출: 점수 N점」 또는 「지각: 0점(제한 시간이 지났음)」
  - 이미 제출했으면 「막힘: 이미 제출함」
  - 제출한 뒤 응시 화면에 다시 들어오면 문항과 제출 단추 없이 「막힘: 이미 제출함. 제출한 답안은 고칠 수 없습니다(점수 N점)」와 `my-answers-link`를 보임(12/7 바꿈. 전에는 「제출: 점수 N점(이미 제출함)」)
- 화면 이탈
  - 응시 화면에서 `visibilitychange`(숨겨짐)나 `blur`(창이 포커스를 잃음)가 생기면 「벗어남」 상태로 바꾸고 1번만 셈
  - 다시 돌아오면(`focus`, 보이게 됨) 상태를 풂. 다만 화면이 보이고 포커스도 있을 때만 풂(`leaveStep`)
    - 12/6 고침: Alt+Tab으로 돌아올 때 숨겨진 채 포커스를 잠깐 받았다 잃는 일이 있어, `focus`만으로 풀면 1번 나간 것을 2번 셈(사례 5)
  - 돌아온 뒤 0.3초(`LEAVE_SETTLE_MS`) 안에 포커스를 잃거나 숨겨지면 세지 않음
    - 12/6 고침: 보이는 채 돌아와 0.01초 만에 Claude 앱 같은 바깥 프로그램이 포커스를 가져가는 일이 있어, 위 규칙만으로는 2번 셈(사례 6)
  - 한 번 벗어날 때마다 서버 액션이 `qz_increment_leave`를 부르고, 돌려받은 횟수로 「응시 화면을 N번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」를 고침

### 7.5 내 답안

- 제출한 응시자만 봄. 문항은 자기 `layout` 순서로 보임
- `my-score`: 점수(지각이면 0)
- 정답 공개 시각 전: `my-answer-row`에 본문과 `my-choice`(고른 선택지 글)만 둠
- 정답 공개 시각 뒤: `correct-choice`(정답 선택지 글)를 더함

### 7.6 순위표

- 서버가 `submitted_at`이 있고 `is_late = false`인 응시만 읽음
- `elapsed`는 `floor((submitted_at - started_at)초)`로 계산함
  - DB 시각 글자를 마이크로초까지 읽어 뺀 뒤 버림(`elapsedSeconds(started_at, submitted_at)`). JS `Date`로 바꾸면 0.001초 아래가 버려져 1초 많게 나올 수 있음(12/7, 사례 7)
- 정렬: 점수 내림차순, 같으면 `elapsed` 오름차순
- 순위: 점수와 `elapsed`가 같으면 같은 순위, 다음 순위는 건너뜀(1, 1, 3)
  - 순수 함수 `rankRows()`로 만들고 Vitest로 시험함
- 한 행의 표지: `rank`, `name`(`display_name`), `score`, `elapsed`. 숫자 칸에는 숫자만 씀

## 8. 화면과 표지

모든 화면 아래(`app/layout.tsx`)에 아래 두 표지를 둠

- `build-sha`: `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`의 앞 7자리. 로컬에서는 `local`
- `submitter`: 「1928 김송연」

| 화면 | 주소 | 표지 |
|---|---|---|
| S1 첫 화면 | `/` | `contest-link`(대회마다. 시작 전·진행 중·끝난 대회 모두, 쪽 나누기 없이), `contest-new`(출제자), `logout`(로그인 시) |
| S2 로그인 | `/login` | `login-email`, `login-password`, `login-submit`, `login-github` |
| S3 역할 선택 | `/onboarding` | 없음 |
| S4 대회 개최 | `/contests/new` | `contest-title`, `contest-starts`, `contest-ends`, `contest-save` |
| S5 대회 화면 | `/contests/[id]` | 출제자: `source-text`, `source-save`, `ai-draft`, `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save`, `question-approve`(초안마다. 본문 글과 같은 카드 안). 응시자: `start-attempt`(새 응시일 때만. 이어 풀기 단추에는 표지 없음), `my-answers-link`. 모두: `leaderboard-link`, `result` |
| S6 응시 화면 | `/contests/[id]/attempt` | `attempt-question`(문항 전체를 1개 화면에), `answer-choice`(그 문항의 `attempt-question` 안에 4개), `submit-answers`, `result` |
| S7 내 답안 | `/contests/[id]/my` | `my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice` |
| S8 순위표 | `/contests/[id]/leaderboard` | `leaderboard-row`, `rank`, `name`, `score`, `elapsed` |
| S9 응시 목록 | `/contests/[id]/attempts` | `leave-count`. 대회 화면의 링크 글자는 「응시 목록」 |

- 자료 출처(`source_origin`) 칸은 `source-text` 옆에 두고, `source-save`가 함께 저장함
- 문항 목록은 초안마다 카드(`<li>`) 1개: 본문 글, 선택지, 기준, 근거, 출처, `question-approve`. 한 카드에 다른 초안의 본문을 두지 않음(2.6.10, 12/4 보완)
- 권한이 없는 화면에 들어오면 데이터 없이 `result`에 「막힘: 권한 없음」을 보임. 로그인이 필요한 화면은 `/login`으로 보냄

## 9. 코드 배치

```
app/
  layout.tsx                    아래쪽 build-sha, submitter
  page.tsx                      S1
  login/page.tsx                S2
  auth/callback/route.ts        깃허브 로그인 복귀
  onboarding/page.tsx           S3
  contests/new/page.tsx         S4
  contests/[id]/page.tsx        S5
  contests/[id]/attempt/        S6
  contests/[id]/my/             S7
  contests/[id]/leaderboard/    S8
  contests/[id]/attempts/       S9
lib/
  server/                       서버 전용(import 'server-only')
    supabase-admin.ts           secret 키 클라이언트
    supabase-session.ts         로그인 세션 클라이언트
    auth.ts                     현재 사용자와 역할 읽기
    actions/                    서버 액션(검사 → DB)
    openrouter.ts               AI 호출
  rules/                        순수 함수(시험 대상)
    approval.ts                 checkApprovable
    time.ts                     시각 해석, 정답 공개 시각, 걸린 시간
    ranking.ts                  rankRows
    shuffle.ts                  layout 만들기
db/schema.sql                   테이블, 제약, 트리거, 함수, 권한
tests/                          Vitest
```

## 10. 일반 보안 수칙

- 사용자가 넣은 글은 React가 그대로 글자로 보이게 함. `dangerouslySetInnerHTML`은 쓰지 않음
- 입력 길이에 상한을 두고, DB 제약에도 같은 상한을 둠
- 오류 화면에 DB 오류 원문이나 키를 보이지 않음
- 비밀값은 2.1항의 자리에만 둠. 커밋 전에 `git diff`로 키가 없는지 확인함

## 11. 구현하는 사람에게 맡기는 것

- 화면 꾸밈(색, 배치): 표지와 위치 규칙만 지키면 자유
- 오픈라우터 모델: `nvidia/nemotron-3.5-super-vl:free`를 `OPENROUTER_MODEL`로 정함(2026-12-03)
  - 처음에는 강의 6장에서 쓴 모델을 쓰려 했으나, 그 모델 이름을 이 컴퓨터의 기록에서 찾지 못함
  - 다음으로 중간 과제(team-formation)에서 1차로 쓴 `google/gemma-4-31b-it`을 골랐으나 쓸 수 없었음
    - 유료판: HTTP 402(이 오픈라우터 계정은 크레딧을 산 적이 없음)
    - 무료판(`:free`): HTTP 429(제공자가 거절함)가 연달아 남
  - 그날 공개 목록의 무료 모델 11개 가운데 JSON 응답 형식을 지원하는 4개에 한국어 자료로 4지선다 1문항을 JSON으로 요청함. `nvidia/nemotron-3.5-super-vl:free`만 HTTP 200, 8.5초, JSON으로 읽힘. 나머지 3개는 429
  - 추론 모델이라 답보다 추론에 토큰을 먼저 씀. `max_tokens`를 넉넉히 주고 reasoning effort를 low로 함(`max_tokens` 5로는 답이 비었음)
  - 무료 모델은 그때그때 거절될 수 있음. 실패하면 공고 2.5절대로 「실패」를 알리고 손으로 넣는 칸을 안내함
- Supabase 프로젝트: 강의 6장이나 8장 프로젝트를 다시 쓸지 새로 만들지는 구현 계획에서 정함
