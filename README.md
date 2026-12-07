# 공정한 온라인 퀴즈 대회 웹 앱

- 제출자: 1928 김송연
- 앱 주소: https://quiz-contest-coral.vercel.app
- 과제 공고: `docs/final-notice-261204.md`(12/4 보완판)
- 화면 아래에 커밋 번호(`build-sha`)와 제출자(`submitter`)가 보임

## 쓰는 법

모든 시각은 한국 시각입니다. 로그인은 「로그인」 화면에서 「깃허브로 로그인」이나 이메일·비밀번호로 합니다. 처음 로그인하면 역할(출제자 또는 응시자)과 표시 이름을 한 번 정하며, 역할은 바꿀 수 없습니다.

### 출제자

1. 첫 화면의 「대회 열기」에서 대회 이름, 시작 시각(지금 이후), 종료 시각(대회 길이 6분~24시간)을 넣고 저장함
2. 대회 화면에서 자료를 붙여 넣어 「자료 저장」을 누름. 문항은 칸에 직접 넣거나 「AI로 문항 초안 만들기」로 만들며, 모두 초안으로 저장됨
3. 문항마다 판단 기준, 근거 문장(자료에서 그대로 따온 문장), 근거의 출처를 확인하고 「승인」함. 승인한 문항이 5~20개여야 응시를 시작할 수 있고, 시작 시각이 지나면 대회와 문항을 바꿀 수 없음. 결과는 대회 화면의 「응시 목록」(화면을 벗어난 횟수 포함)과 「순위표」에서 봄

### 응시자

1. 첫 화면의 대회 목록에서 대회를 고르고, 시작 시각과 종료 시각 사이에 「응시 시작」을 누름(한 대회에 한 번)
2. 응시 화면에서 답을 고르고 「답안 제출」을 누름. 제한 시간은 시작한 때부터 5분이고, 5분이 지난 뒤 제출하면 지각(0점)임. 새로 고치거나 다시 들어오면 같은 응시를 이어 풂
3. 대회 화면의 「내 답안」에서 고른 답과 점수를 봄. 정답은 종료 시각 5분 뒤(정답 공개 시각)부터 보임. 「순위표」에서 순위를 봄

### 외부인(로그인하지 않은 사람)

1. 첫 화면의 대회 목록에서 대회를 골라 대회 이름과 시각을 봄
2. 대회 화면의 「순위표」에서 순위, 표시 이름, 점수, 걸린 시간을 봄. 자료, 문항, 정답은 보이지 않음

## 접근 제한 방식: 2가지 방식을 함께 씀

- 강의 7장 방식: 서버가 선별해 보냄
  - 브라우저는 Supabase DB에 직접 요청하지 않음. 모든 읽기와 쓰기는 Next.js 서버(서버 컴포넌트, 서버 액션, 라우트 핸들러)를 거침
  - 서버는 요청마다 로그인한 사용자(`getUser()`), 역할(`qz_profiles.role`), 대회 주인, DB 시각을 검사한 뒤 secret 키로 DB를 읽고 씀
  - 화면에 필요한 열만 골라 보냄. 정답(`correct_choice`)은 정답 공개 시각 전에는 그 대회의 출제자에게만 보냄
- 강의 8장 방식: Supabase 로그인과 RLS
  - 로그인은 Supabase Auth(깃허브 로그인, 이메일·비밀번호 로그인)로 함
  - `qz_` 테이블 5개는 모두 RLS를 켜고 정책을 하나도 두지 않음. 즉 RLS를 「모두 거절」로 씀
  - `anon`, `authenticated` 역할의 테이블 권한과 함수 실행 권한도 모두 회수함
  - publishable 키나 로그인 토큰으로 테이블과 함수에 직접 보낸 요청 26개가 모두 `42501`로 거절되는 것을 시험함(`docs/PLAN.md` Task 11 Step 5, `tests/attack/rest-attack.mjs`)
- 서버 코드의 실수에 대비해 핵심 규칙은 DB 제약, 트리거 8개, 제출 함수로 한 번 더 막음(`docs/DESIGN.md` 5장)
- 이 방식을 고른 까닭은 `docs/DESIGN.md` 1장에 적음

## DB 구조(공고 2.7.3항에서 바꾼 것)

- 정의 파일: `db/schema.sql`(Supabase MCP로 운영 DB에서 내보낸 판)
- 2.7.3항의 테이블 5개와 열 이름은 모두 그대로 씀
  - 테이블을 나누거나 열을 다른 테이블로 옮기지 않음. `qz_profiles.role`도 그대로 둠
  - 형: `choices`는 `text[]`(꼭 4개), `correct_choice`와 `qz_responses.choice`는 `smallint`(1~4, 섞기 전 번호)
- 더한 열

| 테이블 | 더한 열 | 형 | 까닭 |
|---|---|---|---|
| `qz_profiles` | `created_at` | timestamptz | 만든 시각 기록 |
| `qz_contests` | `source_text` | text(20000자까지) | 대회의 자료. AI 초안의 입력이고, 승인할 때 근거 문장이 이 자료에 있는지 검사함(공고 2.5절 3~4번) |
| `qz_contests` | `source_origin` | text(500자까지) | 자료를 어디서 가져왔는지. AI 초안의 근거 출처로 씀 |
| `qz_contests` | `created_at` | timestamptz | 만든 시각 기록 |
| `qz_questions` | `criterion` | text | 판단 기준(공고 2.5절 3번: 최상급 표현이 있으면 필요) |
| `qz_questions` | `evidence` | text | 근거 문장(공고 2.5절 3번) |
| `qz_questions` | `evidence_source` | text | 근거의 출처(공고 2.5절 3번) |
| `qz_questions` | `origin` | text(`manual` 또는 `ai`) | 손으로 넣은 문항인지 AI가 만든 문항인지 |
| `qz_questions` | `created_at` | timestamptz | 만든 시각 기록 |
| `qz_attempts` | `is_late` | boolean | 지각 제출 여부(공고 2.2절 5번: 5분이 지난 뒤 제출하면 0점, 순위표에서 뺌) |
| `qz_attempts` | `leave_count` | integer(0 이상) | 응시 화면을 벗어난 횟수(공고 2.2절 8번) |
| `qz_attempts` | `layout` | jsonb | 이 응시의 문항 순서와 문항별 선택지 순서(공고 2.2절 7번). 새로 고쳐도 같은 순서를 보이고, 채점은 섞기 전 번호로 함 |

- 더한 제약: 대회 길이 6분~24시간, `(contest_id, player_id)` 유일(한 대회에 한 번 응시), `qz_responses`의 기본 키 `(attempt_id, question_id)` 등. 모두 `db/schema.sql`에 있음

## 문서와 파일

| 무엇 | 경로 |
|---|---|
| PRD | `docs/PRD.md` |
| 설계 | `docs/DESIGN.md` |
| 구현 계획 | `docs/PLAN.md` |
| 시험 계획 | `docs/TEST-PLAN.md` |
| 클로드 작업 규칙 | `CLAUDE.md` |
| 커스텀 명령어 | `.claude/commands/verify.md`(`/verify`: 시험, 빌드, git 상태 보고) |
| 스킬 | `.claude/skills/evidence-log/SKILL.md`(클로드가 틀린 곳의 증거 남기기) |
| 서브에이전트 | `.claude/agents/rule-auditor.md`(규칙 감사), `.claude/agents/security-reviewer.md`(보안 리뷰) |
| 클로드가 틀린 사례 기록 | `report/cases.md` |
| DB 정의 | `db/schema.sql` |

## 로컬에서 돌리기

- `.env.example`을 `.env.local`로 복사하고 값을 채움(`.env.local`은 커밋되지 않음)
  - 비밀값(`SUPABASE_SECRET_KEY`, `OPENROUTER_API_KEY`)에는 `NEXT_PUBLIC_`을 붙이지 않음
- `npm install` 뒤 `npm run dev`
- 시험: `npm test`(규칙 함수 단위 시험), `npm run test:db`(`db/schema.sql`을 메모리 Postgres에 적용해 트리거, 함수, 권한 시험)
