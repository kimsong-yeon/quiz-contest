# 5. MCP 대화 화면

이 장은 공고 3.3절 4번이 요구한 대화 화면 세 가지를 보인다. 세 화면은 모두 이 과제의 작업 세션(「세션 내보내기」)에서 2026년 12월 7일에 찍었으며, 창 맨 위에 세션 이름이 보인다. 대화 화면의 영어 낱말은 도구가 붙인 이름이다. 「Run Playwright code」는 Playwright 코드 실행, 「execute sql」은 SQL 실행을 뜻한다. 화면만으로 알 수 없는 시각과 커밋은 같은 세션의 도구 출력에서 옮겨 적었다.

## 5.1 Playwright MCP로 배포 앱의 기능을 시험한 화면

Playwright MCP로는 배포 앱(커밋 `cc35d0f`)의 기본 기능 8가지를 차례로 시험했다. 크롬 탭 세 개를 열어 쿠키를 나누었다. 탭 0은 출제자1, 「player」 탭은 응시자1, 「outsider」 탭은 로그인하지 않은 사람으로 썼다. 표6은 각 기능의 시험 결과이며, 시각은 협정 세계시(UTC)이다. 화면에 보인 결과와 함께, 같은 때 Supabase MCP로 DB를 읽어 화면과 DB가 같은지 대조했다.

표: 표6. Playwright MCP로 시험한 기본 기능(2026-12-07, 배포 `cc35d0f`)
| 기능 | 한 것 | 결과 |
|---|---|---|
| ① 대회 열기 | 출제자1이 대회 G를 18:10~18:25(한국 시각)로 엶 | DB에 09:10Z~09:25Z로 저장됨 |
| ② 자료와 문항 | G에 지어낸 「별빛마을 과학관」 자료를 넣고 문항 5개를 저장해 승인함 | 화면에 「승인한 문항 5개」 |
| ③ 응시와 제출 | 응시자1이 G에서 응시를 시작하고 4문항은 맞는 답, 1문항은 틀린 답을 골라 제출함(09:11:08Z) | 「제출: 점수 4점」. DB `score` 4, `is_late` false. 응시 화면 원본에 정답 열과 근거 문장 0개 |
| ④ 내 답안 | 정답 공개 전(09:11:23Z)과 공개 뒤(12:19:30Z)에 읽음 | 공개 전에는 정답 0개, 공개 뒤에는 정답 5개가 DB와 같음 |
| ⑤ 순위표 | G의 순위표를 읽음(09:11:38Z) | 「1 응시자1 4 61」. DB 시각 차이 61.43초에서 소수점 아래를 버린 값과 같음 |
| ⑥ 외부인 | 쿠키 없는 탭으로 첫 화면, 대회 화면, 순위표를 읽음 | 순위표 행 1개. 대회 화면 원본에 자료 문장, 정답 열, 응시 목록 0개 |
| ⑦ 깃허브 로그인 | 「깃허브로 로그인」을 누름 | `github.com/login`으로 가고, 돌아올 주소에 배포 주소의 `/auth/callback`이 들어 있음 |
| ⑧ AI 초안 | G에서 「AI로 문항 초안 만들기」를 누름 | 약 4초 만에 「AI 초안 3개를 저장했습니다…」 |

그림12는 같은 시험의 마지막에, 보고서에 넣을 대화 화면을 남기려고 순위표 읽기를 한 번 더 실행한 화면이다(12:53:49Z). 입력 칸에는 배포 앱의 대회 G 순위표 주소를 여는 코드가 있다. 출력 칸에는 그때의 시각, 화면 아래의 `build-sha` `61ecba8`, 순위표 행 「1 응시자1 4 61」이 보인다. 아래쪽 「Open tabs」에는 출제자1, 응시자1(player), 외부인(outsider) 탭 세 개가 보인다. 이 화면은 사용자가 찍었다. 클로드가 화면 조작 도구로 찍으려 했으나 Claude 창이 캡처에 잡히지 않았기 때문이다.

그림: 캡처1_Playwright_시험_a.webp | 그림12. Playwright MCP로 배포 앱의 순위표를 시험한 대화 화면 | 15.5

## 5.2 Supabase MCP로 테이블과 접근 설정을 확인한 화면

Supabase MCP는 읽기 전용(`read_only=true`)으로 연결해, 클로드가 실수로 DB를 바꿀 수 없게 했다. 그림13은 이 MCP의 SQL 실행으로 `qz_` 테이블 5개의 RLS, 정책 수, 역할별 읽기 권한을 확인한 화면이다(12:51:00Z). 질의는 시스템 카탈로그에서 RLS 켬 여부(`relrowsecurity`), 정책 수(`pg_policies`), 역할마다의 테이블 권한(`has_table_privilege`)을 읽었다. 출력의 다섯 행은 모두 RLS가 켜져 있고(`true`) 정책은 0개였다. 로그인하지 않은 역할(`anon`)과 로그인한 역할(`authenticated`)의 읽기 권한은 `false`였고, 서버 역할(`service_role`)만 `true`였다. 권한 원문은 다섯 테이블 모두 `postgres=arwdDxtm/postgres service_role=arwd/postgres`로, `anon`과 `authenticated`가 아예 없었다.

그림: 캡처2_Supabase_권한확인_펼침_a.webp | 그림13. Supabase MCP로 qz_ 테이블의 RLS와 역할별 권한을 확인한 대화 화면 | 15.5

## 5.3 클로드에게 시켜 Supabase MCP로 접근 설정을 바꾼 화면

접근 설정을 바꾸는 일로는 DB 함수의 실행 권한을 회수하고 다시 주는 SQL 17줄을 적용하게 했다. 이 17줄은 당시 `db/schema.sql`(커밋 `fee911d`) 513~529행이다. 서버가 부르는 함수(`qz_submit_attempt`, `qz_increment_leave`, `qz_norm`)는 `service_role`만 실행하게 하고, 트리거 함수 8개는 누구도 직접 실행하지 못하게 한다. 이 변경에는 쓰기가 되는 Supabase MCP(`supabase-write`)를 잠시 따로 연결해 썼다. 그림14와 같이 클로드가 「함수 권한 SQL 17줄을 Supabase에 적용해도 될까요?」라고 묻고, 사용자가 「해」라고 답한 뒤에 실행했다. 결과는 빈 결과(`[]`)로 오류가 없었다. 보낸 SQL은 파일의 17줄과 바이트 단위로 같았다(SHA-256 `e0591fbe…`).

그림: 캡처3_Supabase_권한바꿈_b_보고서용.webp | 그림14. 사용자의 승인을 받고 Supabase MCP로 함수 권한을 다시 적용한 대화 화면 | 15.5

바꾸기 전과 뒤에 같은 공격 시험을 실행해, 설정이 여전히 직접 요청을 막는지 확인했다. 시험 스크립트(`tests/attack/rest-attack.mjs`)는 요청 13개를 publishable 키만으로 한 번, 응시자1의 로그인 토큰으로 한 번 보낸다. 요청에는 테이블 5개 읽기, 정답 열 읽기, 대회 넣기, 역할과 응시 고치기, 답안 지우기, 함수 3개 직접 부르기가 들어 있다. 쓰기 요청은 없는 번호(`00000000-…`)의 행만 고르게 해 실제 데이터를 바꾸지 않게 했다. 아래는 바꾼 뒤(12:25:16Z)의 출력 원문이다. 첫 줄은 같은 명령에서 스크립트보다 먼저 실행한 `git log -1 --oneline`의 출력이다. 이때 실행한 스크립트는 세션의 작업 폴더에 있던 파일이며, 같은 내용을 커밋 `fee911d`에 `tests/attack/rest-attack.mjs`로 넣었다(`diff`로 같음을 확인함). 바꾸기 전(12:23:26Z)의 출력도 26개 모두 같았다. 다만 이번 변경은 이미 같은 권한을 다시 적용한 것이라 바꾼 뒤 읽은 권한도 바꾸기 전과 같았다. 쓰기 MCP 설정은 일을 마친 뒤 사용자의 승인을 받아 지웠다.

```
cc35d0f Task 11 배포 확인 기록: 배포 d4492d7에서 머리글, 쿠키, 다시 로그인, 응시 화면, 순위표
127.0.0.1:47123에서 토큰을 기다림
시험 묶음: 바꾼 뒤
시작: 2026-12-07T12:25:16.981Z
== publishable 키만(anon)
GET qz_profiles → HTTP 401 42501
GET qz_contests → HTTP 401 42501
GET qz_questions → HTTP 401 42501
GET qz_attempts → HTTP 401 42501
GET qz_responses → HTTP 401 42501
GET qz_questions?select=correct_choice → HTTP 401 42501
POST qz_contests → HTTP 401 42501
PATCH qz_profiles → HTTP 401 42501
PATCH qz_attempts → HTTP 401 42501
DELETE qz_responses → HTTP 401 42501
POST rpc/qz_submit_attempt → HTTP 401 42501
POST rpc/qz_increment_leave → HTTP 401 42501
POST rpc/qz_norm → HTTP 401 42501
모두 42501: 예
== 응시자1 로그인 토큰(authenticated)
GET qz_profiles → HTTP 403 42501
(줄임: 같은 요청 12개 모두 HTTP 403 42501)
모두 42501: 예
끝: 2026-12-07T12:25:18.848Z
```
