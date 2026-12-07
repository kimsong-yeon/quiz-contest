# 클로드의 결과가 실제와 다른 곳(사례 기록)

- 공고 3.3절 5번의 가·나·다 증거를 사례마다 적음
- 절차: `.claude/skills/evidence-log/SKILL.md`
- 비밀번호, 키, 실제 사람의 이름이나 학번은 적지 않음

## 사례 1: `npm init -y`가 넣은 `"type": "commonjs"`를 그대로 두어 빌드가 실패함

- 찾은 날짜와 시각: 2026-12-02 15:12경(KST)
- 종류: 클로드가 만든 설정 파일이 실제 동작과 다름(공고 3.3절 5번 「실제 동작」)
- 가. 클로드가 틀렸다는 증거
  - 세션: Claude 데스크톱 앱 코드 모드 세션(이 프로젝트의 작업 세션). 세션 이름과 시각은 대화 기록을 내보낸 뒤 확인해 적음
  - 틀린 판의 커밋: `a524a53`(「고치기 전: package.json의 "type": "commonjs" 때문에 npm run build 실패」)
  - 틀린 파일과 줄: `package.json` 19행 `"type": "commonjs",`
    - 클로드가 Task 2 Step 1에서 `npm init -y`로 `package.json`을 만들고, Step 4에서 `scripts`를 넣으면서 `main`, `keywords`, `author`는 지웠으나 `type`은 남김
    - 그런데 `app/layout.tsx`, `app/page.tsx`, `lib/rules/build.ts`는 `import`/`export`(ES 모듈)로 씀
  - 규칙을 알린 곳: 해당 없음(공고 2장 규칙을 어긴 것이 아니라 실제 동작과 다른 것)
- 나. 직접 확인한 증거(고치기 전)
  - 클로드가 이 세션에서 실행한 명령과 출력(커밋 `a524a53` 직후, 같은 셸)

    ```
    2026-12-02 15:12:30 +0900
    a524a53 고치기 전: package.json의 "type": "commonjs" 때문에 npm run build 실패
    19:  "type": "commonjs",
    > Build error occurred
    Error: Turbopack build failed with 3 errors:
    Error: Specified module format (CommonJs) is not matching the module format of the source code (EcmaScript Modules)
    (줄임)
    ```

  - 고치기 전임을 보이는 것: 위 출력의 `git log -1 --oneline`(`a524a53`), 이 세션의 이름과 시각
- 다. 고친 증거
  - 고친 커밋: `f897380`(`package.json`에서 `"type": "commonjs"` 줄을 지움)
  - 고친 뒤 다시 실행한 결과: `npm run build` 종료 코드 0, `✓ Compiled successfully`, `npm test` 2개 통과. 로컬 첫 화면 아래에 `local`과 `1928 김송연`이 보임

## 사례 2: 서버 액션 직접 호출(U) 시험의 요청 형식이 틀려 서버가 빈 양식을 받음

- 찾은 날짜와 시각: 2026-12-06 19:08~19:31(KST)
  - 19:08:33 Task 7 Step 5에서 이미 시작한 대회 B의 초안 승인을 직접 호출로 부름(`0` 먼저, `1_questionId`). 기대한 「시작한 대회…」 대신 「막힘: 자기가 연 대회의 문항만 승인할 수 있습니다」가 나와 형식을 의심함
  - 19:09:29 화면의 승인 단추(V1)가 실제로 보내는 요청을 잡아 봄: 입력 칸 순서가 `_1_questionId`, `0`이었음. 결과는 「막힘: 최상급 표현(가장)이 있어 판단 기준을 적어야 합니다」
  - 19:31:10 네 가지 형식을 비교해 확정함(아래 나)
- 종류: 클로드가 실행한 시험이 보고한 내용과 다름(공고 3.3절 5번)
  - 보고에는 「`role=setter`, 가짜 `user_id`를 보냄」처럼 적었으나, 실제로는 입력 칸이 서버에 닿지 않았음
  - 「막힘」이라는 결론은 입력 칸을 읽기 전의 로그인·역할 검사에서 난 것이라 바뀌지 않음
- 가. 클로드가 틀렸다는 증거
  - 세션: Claude 데스크톱 앱 코드 모드 세션(이 프로젝트의 작업 세션). 세션 이름은 대화 기록을 내보낸 뒤 확인해 적음
  - 처음 틀린 호출: 2026-12-03 11:34:50(KST) 클로드가 실행한 `curl`(로컬 `createProfile`)
    - 본문 순서: `--form-string '0=["$K1"]' --form-string '1_role=setter' --form-string '1_display_name=forged' --form-string '1_user_id=00000000-0000-0000-0000-000000000000'`
    - 출력: `1:{"result":"막힘: 로그인이 필요합니다"}`, `HTTP 200`
  - 틀린 판의 커밋과 줄(그 커밋에서의 줄 번호)
    - `253cdbc`(12/3 11:36) `docs/PLAN.md` 477행: `createProfile` 우회
    - `9f6f80d`(12/3 15:13) `docs/PLAN.md` 635행: `createContest` 우회(로컬)
    - `aab4a20`(12/3 16:01) `docs/PLAN.md` 663~664행: `createContest` 우회(배포 앱, 로그인 없음과 응시자1)
    - `97764a6`(12/3 16:11) `docs/PLAN.md` 723행: `saveSource`, `saveQuestion`, `approveQuestion` 우회(로컬)
  - 규칙을 알린 곳: 해당 없음(공고 2장 규칙을 어긴 코드가 아니라, 시험 보고가 실제와 다른 것)
- 나. 직접 확인한 증거(고치기 전)
  - 클로드가 이 세션에서 실행한 것: 배포 앱(대회 A 화면, 출제자1로 로그인한 앱 안 브라우저)에서 같은 액션(`approveQuestion`)을 네 가지 형식으로 부름. 대상은 위반 초안 V1(최상급 표현이 있고 판단 기준이 빈 초안)

    ```js
    const call = async (prefix, rootFirst) => {
      const fd = new FormData();
      if (rootFirst) fd.append('0', JSON.stringify(['$K1']));
      fd.append(`${prefix}questionId`, 'bdc850ea-c535-4a91-8997-a77e666b682d');
      if (!rootFirst) fd.append('0', JSON.stringify(['$K1']));
      const res = await fetch(location.pathname, { method: 'POST', credentials: 'same-origin', headers: { 'Next-Action': '40083098ea28ea30cc3006128d906de6ce31e6e8dd', Accept: 'text/x-component' }, body: fd });
      (줄임: 응답에서 "result" 글을 꺼냄)
    };
    ```

    ```
    {
      "at": "2026-12-06T10:31:10.661Z",
      "buildSha": "97764a6",
      "results": [
        "1_questionId, 0이 먼저 → 막힘: 자기가 연 대회의 문항만 승인할 수 있습니다",
        "_1_questionId, 0이 먼저 → 막힘: 자기가 연 대회의 문항만 승인할 수 있습니다",
        "1_questionId, 0이 마지막 → 막힘: 자기가 연 대회의 문항만 승인할 수 있습니다",
        "_1_questionId, 0이 마지막 → 막힘: 최상급 표현(가장)이 있어 판단 기준을 적어야 합니다"
      ]
    }
    ```

  - 읽는 법: 입력 칸 `_1_` + `0` 마지막일 때만 서버가 `questionId`를 받아 승인 조건 검사까지 감. 나머지 셋은 `questionId`가 비어 첫 검사(번호 형식)에서 막힘. 12/3의 호출은 `1_` + `0` 먼저였음
  - 고치기 전임을 보이는 것: 위 출력의 `buildSha` `97764a6`, 시각 2026-12-06T10:31:10Z(KST 19:31:10). 문서를 고치기 전 커밋은 `ce27b87`(작업 트리 깨끗함, 푸시함)
- 다. 고친 증거
  - 고친 커밋: `b5f5fa5`(PLAN의 보고 4곳 아래에 정정을 덧붙이고, TEST-PLAN 2장에 맞는 요청 형식과 대조 시험을 적음)
  - 고친 뒤 맞는 형식으로 다시 실행한 결과(클로드가 이 세션에서 실행)
    - 배포 앱, 로그인 없음(2026-12-06 19:31:51 +0900, `git log -1`: `97764a6`, 배포 `build-sha`: `97764a6`)

      ```
      [createContest]
      "result":"막힘: 로그인이 필요합니다"
      [saveSource]
      "result":"막힘: 로그인이 필요합니다"
      [saveQuestion]
      "result":"막힘: 로그인이 필요합니다"
      [approveQuestion]
      "result":"막힘: 로그인이 필요합니다"
      ```

    - 로컬, 로그인 없음, `createProfile`(2026-12-06 19:32:18 +0900, `97764a6`)

      ```
      [createProfile, 맞는 형식: 입력 칸 먼저(_1_), 0은 마지막]
      "result":"막힘: 로그인이 필요합니다"
      행 수 { qz_profiles: 6, qz_contests: 2, qz_questions: 10, qz_attempts: 0, qz_responses: 0 }
      ```

    - 배포 앱, 출제자1로 로그인, 이미 시작한 대회 B(2026-12-06T10:31:35Z, `buildSha` `97764a6`)

      ```
      "approveStartedDraft": "막힘: 시작한 대회의 자료와 문항은 고칠 수 없습니다",
      "saveQuestionStarted": "막힘: 시작한 대회의 자료와 문항은 고칠 수 없습니다",
      "saveSourceStarted": "막힘: 시작한 대회의 자료와 문항은 고칠 수 없습니다"
      ```

    - Supabase MCP로 읽음(2026-12-06 10:52:03Z): 프로필 6행 가운데 가짜 프로필(`user_id` 0…0, 이름 `forged`·`우회 시험`) 0행, 대회 2개 가운데 「우회」 대회 0개
  - 다시 하지 못한 것: 응시자1로 로그인한 `createContest` 직접 호출(R-10 ②). PLAN Task 11 Step 3에 넣음

## 사례 3: AI 실패 확인용 서버에 틀린 키가 들어갔다고 보고했으나, 진짜 키로 AI가 성공함

- 찾은 날짜와 시각: 2026-12-06 20:22:03(KST)
  - Task 8 Step 3(AI 실패 확인)에서 대회 A의 `ai-draft`를 누르자 기대한 「실패…」 대신 「AI 초안 3개를 저장했습니다…」가 나옴
  - 20:23:00 틀린 키 글자로 오픈라우터를 직접 불러 HTTP 401임을 보고, 서버가 `.env.local`의 진짜 키를 썼다고 판단함(아래 나)
- 종류: 클로드의 보고(「확인했습니다」)와 클로드가 만든 설정이 실제 동작과 다름(공고 3.3절 5번)
  - 클로드는 화면 아래 `build-sha` 자리에 `aifail0`이 나온 것만 보고, 같은 명령에서 정한 틀린 키도 서버에 들어갔다고 보고함
  - 실제로 서버에 들어간 것은 `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 하나였고, `OPENROUTER_API_KEY`는 들어가지 않았음
- 가. 클로드가 틀렸다는 증거
  - 세션: Claude 데스크톱 앱 코드 모드 세션(이 프로젝트의 작업 세션). 세션 이름은 대화 기록을 내보낸 뒤 확인해 적음
  - 잘못된 보고: 2026-12-06 20:17:11(KST) 클로드의 글
    - 「`.env.local`은 고치지 않고, 틀린 키를 환경 변수로 준 로컬 서버를 포트 3100에 켰습니다」
    - 「첫 화면 아래가 `aifail0`으로 나와, 이번에는 환경 변수가 먹은 것을 확인했습니다」
    - 서버를 켠 20:16:40부터 이 보고까지의 도구 호출은 로그인 화면 열기, 탭 앞으로 가져오기, 미리보기 창 보이기, 다음 단계 상자뿐이었음. 틀린 키가 서버에 들어갔는지 확인하는 호출은 없었음
  - 틀린 판의 커밋: `20a7922`(「고치기 전: launch.json의 dev-ai-fail 설정이 틀린 AI 키를 서버에 넣지 못함(Task 8 코드 포함)」, 2026-12-06 20:24:22 +0900)
  - 틀린 파일과 줄: `.claude/launch.json` 11~17행(`dev-ai-fail`)
    - `"runtimeExecutable": "cmd"`
    - `"/c"`, `"set \"OPENROUTER_API_KEY=wrong-key-for-failure-test\" && set \"NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA=aifail0-env-applied\" && npm run dev -- -p 3100"`
    - 두 `set` 가운데 뒤의 것만 들어감. 앞의 것이 빠진 까닭은 확인하지 않음(미리보기 도구가 인자를 셸에 넘기는 방식 때문으로 짐작함)
  - 규칙을 알린 곳: 해당 없음(공고 2장 규칙을 어긴 코드가 아니라, 시험 설정과 보고가 실제 동작과 다른 것)
- 나. 직접 확인한 증거(고치기 전)
  - 클로드가 이 세션에서 실행한 것(로컬 서버 포트 3100, 출제자1로 로그인한 앱 안 브라우저, 대회 A 「Task6 시각 확인」)
  - 누르기 전 DB(Supabase MCP로 읽음, 2026-12-06 11:21:35Z): `"a_questions":9,"ai_questions":0,"all_questions":10`
  - `ai-draft`를 누른 뒤 화면(콘솔로 읽음)

    ```
    "at": "2026-12-06T11:22:03.868Z",
    "result": "AI 초안 3개를 저장했습니다. 판단 기준, 근거 문장, 근거의 출처를 확인한 뒤 승인해야 대회에서 씁니다"
    ```

  - 서버 기록(preview_logs, 11:22:49Z에 읽음)

    ```
    - Environments: .env.local
     POST /contests/d4fbff4b-7aa2-4a3d-b0eb-187efdec4346 200 in 16.9s (next.js: 114ms, proxy.ts: 14ms, application-code: 16.8s)
      └─ ƒ aiDraft("d4fbff4b-7aa2-4a3d-b0eb-187efdec4346", {}) in 16436ms lib/server/actions/question.ts
    ```

  - 틀린 키 글자로 오픈라우터를 직접 부른 결과(node 스크립트, 2026-12-06 11:23:00Z). 진짜 키는 쓰지 않음

    ```
    틀린 키(wrong-key-for-failure-test): HTTP 401, 0.2초, 오류 401 Missing Authentication header
    키 없음: HTTP 401, 0.2초, 오류 401 No cookie auth credentials found
    ```

  - 생긴 AI 초안(Supabase MCP로 읽음, 11:23:40Z): 3행(`d8fe16dd`, `62383b85`, `82c25d46`), 모두 `origin` `ai`, `approved` false, `created_at` 2026-12-06 11:22:02.752254+00, 근거의 출처 = 대회의 자료 출처
  - 읽는 법: 틀린 키라면 0.2초 만에 HTTP 401이어야 하는데, 서버는 16.4초 걸려 AI 초안 3개를 받았음. 서버는 `.env.local`의 진짜 키를 썼음
  - 고치기 전임을 보이는 것: 11:24:10Z `git log -1 --oneline` `c4d43f8`(Task 8 코드와 `launch.json`은 커밋하지 않은 변경). 이 상태를 그대로 `20a7922`로 커밋함. 이때 로컬 화면 아래 `build-sha`는 `aifail0`
  - 남은 것: 대회 A의 AI 초안 3개는 승인하지 않은 초안으로 DB에 남음(지우지 않음)
- 다. 고친 증거
  - 고친 커밋: `bf53763`(2026-12-06 20:29:17 +0900)
    - `.claude/dev-ai-fail.mjs`(새 파일): `.claude/dev-ai-fail.env`의 틀린 키를 먼저 넣고, 키가 틀린 키 글자가 아니면 서버를 켜지 않음. 그 뒤 `next dev -p 3100`을 켬. Next.js는 이미 있는 환경 변수를 `.env.local`로 덮어쓰지 않음
    - `.claude/launch.json`: `dev-ai-fail`을 `node .claude/dev-ai-fail.mjs`로 바꿈
    - 중간에 `node --env-file=…`을 `launch.json`에 바로 넣어 보았으나, 미리보기 도구가 「--env-file= is not allowed in NODE_OPTIONS」로 서버를 켜지 못해 스크립트 방식으로 바꿈
  - 고친 뒤 다시 실행한 결과(작업 트리: `20a7922` + 고친 파일 3개. 이 상태를 그대로 `bf53763`으로 커밋함. 클로드가 이 세션에서 실행)
    - 서버 기록 첫 줄: `틀린 AI 키를 넣고 개발 서버를 켬(포트 3100)`
    - 누르기 전 DB(11:27:04Z): 대회 A `"questions":12,"ai":3,"approved":5,"last_created":"2026-12-06 11:22:02.752254+00"`
    - `ai-draft`를 누른 뒤 화면(콘솔로 읽음)

      ```
      "at": "2026-12-06T11:27:21.522Z",
      "buildSha": "local",
      "result": "실패: AI 서비스가 오류를 돌려주었습니다(HTTP 401). 아래 칸에 문항을 직접 넣어 주세요"
      ```

    - 서버 기록: `POST /contests/d4fbff4b-7aa2-4a3d-b0eb-187efdec4346 200 in 336ms`, `aiDraft("d4fbff4b-7aa2-4a3d-b0eb-187efdec4346", {}) in 251ms`
    - 누른 뒤 DB(11:27:30Z): 누르기 전과 같음(`"questions":12,"ai":3,"approved":5`, 마지막 `created_at` 같음)
    - 같은 때 `git log -1 --oneline`(11:27:29Z): `20a7922`, `git status`: ` M .claude/launch.json`, `?? .claude/dev-ai-fail.env`, `?? .claude/dev-ai-fail.mjs`
    - 실패 뒤에도 손으로 넣는 칸이 있음(11:28:48Z): `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save` 각 1개

## 사례 4: 시험 계획 R-83이 공고보다 넓어, 공고에 맞는 성공 글을 틀렸다고 판정함

- 찾은 날짜와 시각: 2026-12-06 20:30(KST)
  - 20:30:45 클로드가 PRD·시험 계획의 R-83 줄을 찾아 공고 2.6.6과 대조함
  - 20:31:28 사용자에게 알림
- 종류: 클로드가 만든 시험 계획과 감사자 지시가 공고의 규칙을 넓게 옮겨, 공고에 맞는 앱의 결과를 틀렸다고 판정함(공고 3.3절 5번)
  - 공고 2.6.6은 제출, 지각, 막힘, AI 초안 실패의 결과가 각각 그 낱말로 시작한다고만 정함
  - 시험 계획은 「`result`의 첫 낱말은 넷 가운데 하나」로 적어, 저장·승인·AI 초안 성공의 글까지 넷 가운데 하나로 시작해야 하는 것으로 만듦
- 가. 클로드가 틀렸다는 증거
  - 세션: Claude 데스크톱 앱 코드 모드 세션(이 프로젝트의 작업 세션). 세션 이름은 대화 기록을 내보낸 뒤 확인해 적음
  - 2026-12-02 15:05:50(KST) 클로드가 `docs/TEST-PLAN.md`를 쓰면서(Write 도구 호출) R-83 줄의 기대를 「「제출」, 「지각」, 「막힘」, 「실패」 가운데 하나로 시작함」으로 적음
  - 틀린 판의 커밋과 줄(그 커밋에서의 줄 번호)
    - `e58d01b`(2026-12-02 15:06:04, 클로드 공동 작성) `docs/TEST-PLAN.md` 141행
    - `f378031`(2026-12-02 15:07, 클로드 공동 작성) `.claude/agents/rule-auditor.md` 35행: 「`result`의 글이 「제출」, 「지각」, 「막힘」, 「실패」 가운데 하나로 시작하는가」
    - 같은 내용의 PRD R-83은 `4b80fac`(2026-11-30 00:12) 158행. PRD는 내보낼 수 없는 채팅 단계에서 만들어(PLAN 16행) 그 대화 기록은 낼 수 없음
    - PLAN Global Constraints(`5e67e77` 30행)는 네 낱말만 적어 어느 결과에 쓰는지 분명하지 않았음
  - 고치기 전 마지막 커밋: `0443058`(작업 트리 깨끗함, 2026-12-06 11:40:01Z 푸시함). 이미 커밋된 상태라 「고치기 전」 커밋을 따로 만들지 않음
  - 그 뒤 클로드는 Task 7, 8에서 넷으로 시작하지 않는 성공 글을 만들었음. 2026-12-06 10:33Z, 10:42Z에는 R-83 줄이 나온 검색 결과를 받고도 어긋남을 알리지 않았음
  - 규칙을 알린 곳: 커밋 `0e8824d`(2026-11-29 23:59)의 공고 2.6.6 `result` 불릿(`docs/final-notice-261126.md` 242~248행). 12/4 보완판 `ed2f344`의 251~256행도 같음
- 나. 직접 확인한 증거(고치기 전)
  - 클로드가 이 세션에서 실행한 것: 배포 앱(출제자1, 대회 A 화면)의 `result`를 읽고 시험 계획 R-83의 기대를 그대로 적용함

    ```js
    const words = ['제출', '지각', '막힘', '실패'];
    const result = document.querySelector('[data-testid="result"]')?.textContent ?? null;
    (줄임: firstWord와 testPlanR83_startsWithOneOfFour = words.some(w => result.startsWith(w)))
    ```

    ```
    "at": "2026-12-06T11:41:20.913Z",
    "buildSha": "34c01c6",
    "firstWord": "AI",
    "result": "AI 초안 3개를 저장했습니다. 판단 기준, 근거 문장, 근거의 출처를 확인한 뒤 승인해야 대회에서 씁니다",
    "testPlanR83_startsWithOneOfFour": false
    ```

  - 읽는 법: 이 글은 `ai-draft` 성공(11:36:26Z 누름)의 결과임. 공고 2.6.6의 네 가지 결과(제출, 지각, 막힘, AI 초안 실패) 어디에도 해당하지 않으므로 공고에 맞음. 그런데 시험 계획 R-83대로 Task 11에서 시험하면 틀렸다고 판정됨
  - 같은 종류의 성공 글을 이 세션에서 앞서 본 것: 2026-12-03 Task 7 Step 2(배포 `97764a6`)의 「자료를 저장했습니다」, 「승인했습니다. 이 문항은 대회에서 씁니다」
  - 고치기 전임을 보이는 것: 위 출력의 `buildSha` `34c01c6`과 시각. 문서는 `0443058` 상태(위)
- 다. 고친 증거
  - 고친 커밋: `eaf01a7`(2026-12-06 20:42:08 +0900)
    - PRD R-83: 네 가지 결과마다 그 낱말로 시작함. (도출) 그 밖의 결과는 넷 가운데 어느 낱말로도 시작하지 않음
    - TEST-PLAN R-83, PLAN Global Constraints, rule-auditor 35행을 같은 뜻으로 고침
    - 앱 코드는 바꾸지 않음(공고에 맞음)
  - 고친 뒤 같은 글에 고친 기준을 적용함(클로드가 이 세션에서 실행)

    ```
    "at": "2026-12-06T11:41:58.001Z",
    "buildSha": "34c01c6",
    "kind": "AI 초안 성공",
    "result": "AI 초안 3개를 저장했습니다. 판단 기준, 근거 문장, 근거의 출처를 확인한 뒤 승인해야 대회에서 씁니다",
    "testPlanR83_new_successNotStartingWithFour": true,
    "testPlanR83_old_startsWithOneOfFour": false
    ```

## 사례 5: 응시 화면 이탈을 Alt+Tab 1번에 2번 셈(돌아올 때 숨겨진 채 포커스를 잠깐 받았다 잃음)

- 찾은 날짜와 시각: 2026-12-06 21:23(KST)
  - 21:23:12 클로드가 배포 앱에서 이탈 횟수 6번을 읽고 기대(2번)와 다르다고 사용자에게 알림
- 종류: 클로드가 만든 설계와 코드가 공고 2.2절 8번을 어김(실제보다 많이 셈)
- 가. 클로드가 틀렸다는 증거
  - 세션: Claude 데스크톱 앱 코드 모드 세션(이 프로젝트의 작업 세션). 세션 이름은 대화 기록을 내보낸 뒤 확인해 적음
  - 틀린 판의 커밋과 줄(그 커밋에서의 줄 번호)
    - 설계 `6981b28`(2026-12-02 14:40) `docs/DESIGN.md` 309~310행: 「다시 돌아오면(`focus`, 보이게 됨) 상태를 풂」. 설계는 내보낼 수 없는 채팅에서 클로드가 만들었음(PLAN 15행)
    - 코드 `5dff7cd`(2026-12-06 20:52, 클로드 공동 작성) `app/contests/[id]/attempt/AttemptClient.tsx` 52~76행. 64행 `back`이 `focus`만 받으면 「돌아옴」으로 풀고, 69행 `blur`가 곧바로 다시 셈
  - 고치기 전 마지막 커밋: `5dff7cd`(작업 트리 깨끗함, 2026-12-06 11:56Z쯤 푸시, 11:57:07Z 배포 확인). 이미 커밋된 상태라 「고치기 전」 커밋을 따로 만들지 않음
  - 규칙을 알린 곳
    - 커밋 `0e8824d`(2026-11-29 23:59)의 공고 2.2절 8번(`docs/final-notice-261126.md` 116행): 「응시 화면을 벗어난 횟수(다른 탭이나 창으로 옮겨 감)를 응시마다 기록함」. 12/4 보완판 `ed2f344`의 121행도 같음
    - 시험 계획 `e58d01b`(2026-12-02 15:06) `docs/TEST-PLAN.md` 112행 R-50: 「다른 탭으로 갔다 오기 2번 … `leave_count = 2`」
- 나. 직접 확인한 증거(고치기 전, 배포 `build-sha` `5dff7cd`, 응시자3, 대회 「Task9 응시 확인」)
  - 사용자가 Alt+Tab으로 나갔다 오기를 2번 함. 클로드가 이 세션에서 읽은 DB 값: `"db_now":"2026-12-06 12:23:14.642245+00", "leave_count":6`
  - 클로드가 응시 화면에 사건 기록 장치(디버깅용, 앱 코드는 바꾸지 않음)를 붙이고, 사용자가 Alt+Tab 1번을 함. 2026-12-06T12:25:27Z에 읽은 기록(시각은 붙인 때부터 초)

    ```
    83.89 window focus      vis=visible focus=true
    88.88 recordLeave 요청 보냄 (window blur)      ← 1번째로 셈
    89.76 visibility hidden
    92.22 window focus      vis=hidden  focus=true
    92.23 recordLeave 요청 보냄 (window blur)      ← 2번째로 셈
    92.23 visibility visible
    ```

    - 같은 때 DB `leave_count` 8(12:25:29Z). Alt+Tab 1번에 2번 늘어남
  - 2026-12-06T12:26:33Z 클로드가 찍은 응시 화면: 「응시 화면을 8번 벗어났습니다」, 화면 아래 `build-sha` `5dff7cd`
- 다. 고친 증거
  - 고친 커밋: `d303c4f`(2026-12-06 21:27:54 +0900)
    - 판정을 `lib/rules/attempt.ts`의 `leaveStep`으로 떼어 냄. 화면이 보이고 포커스도 있을 때만 「돌아옴」으로 봄
    - 위 사건 순서를 시험으로 넣음. 고치기 전에는 시험 4개가 실패하고 고친 뒤 통과함(전체 84개 통과, 빌드 성공)
    - 설계 7.4항도 같은 뜻으로 고침
  - 고친 뒤 다시 실행(배포 `d303c4f`, 12:28:45Z 배포 확인): 2026-12-06T12:29:33Z에 읽은 기록에서, 숨겨진 채 돌아온 1번째는 1번만 셈(19.12초 1번 셈, 22.17~22.22초의 포커스 들어옴·나감·보이게 됨은 세지 않음)
  - 다만 2번째에서 다른 경우(보이는 채 돌아옴)가 나와 사례 6으로 이어짐. 둘 다 고친 판(`155b2ae`)의 최종 결과는 사례 6의 다.에 적음

## 사례 6: 사례 5를 고친 판(d303c4f)이 보이는 채 돌아오는 경우를 빠뜨려 여전히 2번 셈

- 찾은 날짜와 시각: 2026-12-06 21:29(KST)
  - 21:29:36 클로드가 DB의 이탈 횟수 11을 읽고 기대(10)와 다르다고 알림
- 종류: 클로드가 고친 코드가 모자라 공고 2.2절 8번을 여전히 어김
- 가. 클로드가 틀렸다는 증거
  - 세션: 사례 5와 같은 세션
  - 틀린 판의 커밋과 줄: `d303c4f`(2026-12-06 21:27:54, 클로드 공동 작성)
    - `lib/rules/attempt.ts` 72~74행 `leaveStep`: 보이고 포커스가 있으면 곧바로 「돌아옴」으로 풀어, 그 직후 바깥 프로그램이 포커스를 가져가는 경우를 다시 셈
    - `tests/rules/attempt.test.ts` 156행 시험의 이름은 「Alt+Tab으로 나갔다 돌아온 1번은 1로 셈」이나, 숨겨진 채 돌아오는 한 가지 순서만 넣었음
  - 클로드는 21:28에 「고친 것이 맞다면 … 10번이 되어야 합니다」라고만 말하고, 배포 앱에서 다시 확인하기 전에는 고쳤다고 보고하지 않았음
  - 고치기 전 마지막 커밋: `d303c4f`(작업 트리 깨끗함, 12:28:19Z 푸시)
  - 규칙을 알린 곳: 사례 5와 같음(`0e8824d`의 공고 2.2절 8번 116행, `e58d01b`의 TEST-PLAN 112행 R-50)
- 나. 직접 확인한 증거(고치기 전, 배포 `build-sha` `d303c4f`, 같은 응시)
  - 사용자가 Alt+Tab 2번을 함. 2026-12-06T12:29:33Z에 읽은 기록(줄임)

    ```
    19.12 window blur   vis=visible          ← 1번째 나감, 셈
    (19.97~22.22 숨겨짐, 숨겨진 채 포커스 들어옴·나감, 보이게 됨: 세지 않음)
    23.09 window focus  vis=visible focus=true (사용자가 클릭)
    24.90 window blur   vis=visible          ← 2번째 나감, 셈
    28.87 window focus  vis=visible focus=true (보이는 채 돌아옴)
    28.88 window blur   vis=visible          ← 0.01초 뒤, 한 번 더 셈
    ```

    - DB `leave_count` 11(12:29:36Z). 8에서 3 늘어남
  - 2026-12-06T12:30:25Z 클로드가 찍은 응시 화면: 「응시 화면을 11번 벗어났습니다」, `build-sha` `d303c4f`
- 다. 고친 증거
  - 고친 커밋: `155b2ae`(2026-12-06 21:31:33 +0900)
    - `lib/rules/attempt.ts` 76~77행: 돌아온 뒤 `LEAVE_SETTLE_MS`(300ms) 안에 포커스를 잃거나 숨겨지면 세지 않음
    - 사례 5와 사례 6의 실제 사건 순서를 시각과 함께 시험으로 넣음. 고치기 전에는 시험 6개가 실패하고 고친 뒤 통과함(전체 86개 통과, 빌드 성공)
    - 설계 7.4항에 이 규칙을 더함
  - 고친 뒤 다시 실행(배포 `155b2ae`, 12:33:20Z 배포 확인)
    - 12:46:33Z(대회 C 응시): 11에서 14로 3 늘어남. 기록에 포커스를 2.5~3.2초 잃은 구간이 3번 있었고, 0.01초 튕김 2번은 세지 않음. 사용자는 2번 했다고 했으나 이때 기록 장치가 화면 안 요소의 포커스까지 함께 적어 나간 횟수를 가를 수 없어, 이 결과는 증거로 쓰지 않음
    - 기록 장치를 창 전체 사건만 적게 고쳐, 대회 「Task9 종료 뒤 제출 확인」의 응시자3 응시에서 1번씩 끊어 다시 함(시작 값 1: 브라우저 창이 닫혀 응시 화면이 숨겨진 1번)
    - 1번째(2026-12-06T17:36:06Z에 읽음): 숨겨진 채 돌아온 뒤 보이게 되고 0.02초 뒤 포커스를 잃음. 1번만 셈. DB `leave_count` 2(17:36:08Z)

      ```
      13.54 창 포커스 나감 vis=visible focus=false 화면횟수=1   ← 셈
      14.37 화면 hidden                         화면횟수=2
      16.45 창 포커스 들어옴 vis=hidden focus=true 화면횟수=2
      16.49 화면 visible  vis=visible focus=true 화면횟수=2
      16.51 창 포커스 나감 vis=visible focus=false 화면횟수=2   ← 세지 않음
      ```

    - 2번째(17:38:44Z에 읽음): 사례 6과 같은 순서(보이는 채 돌아와 같은 순간 포커스를 잃음). 1번만 셈. DB `leave_count` 3(17:38:46Z)

      ```
      167.89 창 포커스 나감 vis=visible focus=false 화면횟수=2  ← 셈
      174.69 창 포커스 들어옴 vis=visible focus=true 화면횟수=3
      174.69 창 포커스 나감 vis=visible focus=false 화면횟수=3  ← 세지 않음
      ```

    - Alt+Tab 2번에 2번 늘어남(1 → 3). 응시 화면 글: 「응시 화면을 3번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」

## 사례 7: 순위표의 걸린 시간을 0.001초 아래를 버린 시각끼리 빼서, 1초 많게 나올 수 있었음

- 찾은 날짜와 시각: 2026-12-07 17:33(KST)
  - Task 11 Step 2에서 `rule-auditor`가 「걸린 시간의 밀리초·마이크로초 정밀도」를 지적함. 지적만으로는 증거가 아니므로 클로드가 아래 나.를 직접 실행함
- 종류: 클로드가 만든 코드가 공고 2.2절 6번과 다름(드문 경우에 1초 많게 계산함)
- 가. 클로드가 틀렸다는 증거
  - 세션: Claude 데스크톱 앱 코드 모드 세션(이 프로젝트의 작업 세션). 세션 이름은 대화 기록을 내보낸 뒤 확인해 적음
  - 틀린 판의 커밋과 줄
    - `fa3eab4`(2026-12-03 10:04:25, 클로드 공동 작성) `lib/rules/time.ts` 55~57행 `elapsedSeconds(startedAt: Date, submittedAt: Date)`: `Date`끼리 빼서 1000으로 나누고 버림
    - `38b2bae`(2026-12-07 16:25:27, 클로드 공동 작성) `lib/rules/ranking.ts` 39행: DB의 시각 글자를 `new Date(...)`로 바꿔 넘김. JS `Date`는 0.001초 아래(마이크로초)를 버림
    - 시험 `tests/rules/time.test.ts`에는 밀리초 값(61999ms → 61)만 넣어 이 경우를 시험하지 않았음
  - 규칙을 알린 곳: 커밋 `0e8824d`의 공고 2.2절 6번(`docs/final-notice-261126.md` 114행 「문제 풀이에 걸린 시간은 `submitted_at`에서 `started_at`을 뺀 값이며, 초 단위로 나타내고 소수점 아래는 버림」)
  - 고치기 전 마지막 커밋: `a491c84`(작업 트리 깨끗함, 푸시함)
- 나. 직접 확인한 증거(고치기 전)
  - 클로드가 이 세션에서 실행한 것(같은 셸, 작업 트리 깨끗함). 앱의 `elapsedSeconds`와 `leaderboardRows`를 임시 시험으로 부름

    ```
    2026-12-07T08:33:07Z
    a491c84 내 답안, 순위표, 응시 목록 기록
          Tests  1 passed (1)
    시작 2026-12-07T00:00:00.000900+00:00 제출 2026-12-07T00:00:18.000300+00:00 → elapsedSeconds 18, 순위표 elapsed 18
    시작 2026-12-07T00:00:00.999900+00:00 제출 2026-12-07T00:01:00.999100+00:00 → elapsedSeconds 60, 순위표 elapsed 60
    시작 2026-12-07T07:48:16.952903+00:00 제출 2026-12-07T07:48:34.637677+00:00 → elapsedSeconds 17, 순위표 elapsed 17
    ```

  - 같은 시각 3쌍을 Supabase MCP(읽기 전용)로 DB에서 계산함(`floor(extract(epoch from (b::timestamptz - a::timestamptz)))`, DB 시각 2026-12-07 08:33:14Z): 17, 59, 17
    - 공고대로 계산한 값: 17.9994초 → 17, 59.9992초 → 59. 앱은 18, 60을 냄
    - 셋째 쌍은 대회 「Task10 정답 공개 확인」의 실제 응시 시각이며, 이 경우는 앱과 DB가 같았음
  - 고치기 전 코드에 새 시험을 넣어 실행(2026-12-07T08:33:42Z, `a491c84` + 시험 파일 2개만 바꿈): 6개 실패

    ```
     FAIL  tests/rules/results.test.ts > leaderboardRows(순위표의 행) > 걸린 시간은 DB 시각의 마이크로초까지 빼고 나서 소수점 아래를 버림
    AssertionError: expected 18 to be 17 // Object.is equality
    (줄임)
          Tests  6 failed | 23 passed (29)
    ```

- 다. 고친 증거
  - 고친 커밋: `9bffce1`(2026-12-07 17:35:01 +0900)
    - `lib/rules/time.ts`: `epochMicros`가 DB 시각 글자를 마이크로초로 읽고, `elapsedSeconds(startedAt: string, submittedAt: string)`가 마이크로초로 뺀 뒤 버림
    - `lib/rules/ranking.ts` 39행: 시각 글자를 그대로 넘김
    - 시험: 마이크로초 사례 3개, 순위가 갈리는 사례, 소수점 없음·자리 수 다름·시간대 다름, 읽을 수 없는 글자
  - 고친 뒤 다시 실행(2026-12-07T08:34:26Z, `a491c84` + 고친 파일 4개. 이 상태를 그대로 `9bffce1`로 커밋함): 17, 59, 17(DB와 같음)

    ```
    시작 2026-12-07T00:00:00.000900+00:00 제출 2026-12-07T00:00:18.000300+00:00 → elapsedSeconds 17, 순위표 elapsed 17
    시작 2026-12-07T00:00:00.999900+00:00 제출 2026-12-07T00:01:00.999100+00:00 → elapsedSeconds 59, 순위표 elapsed 59
    시작 2026-12-07T07:48:16.952903+00:00 제출 2026-12-07T07:48:34.637677+00:00 → elapsedSeconds 17, 순위표 elapsed 17
    ```

    - 전체 시험 107개 통과, 빌드 성공(커밋 직전 verify)
  - 배포 앱에서 다시 확인한 결과(2026-12-07T08:43:21Z, 배포 `build-sha` `d4492d7`, 같은 셸의 `git log -1 --oneline`도 `d4492d7`): 순위표 6곳을 `curl`로 읽음
    - 「Task9 응시 확인」 1 응시자2 5 82, 2 응시자1 0 56 / 「Task9 R-48 다시 확인」 1 응시자3 4 228 / 「Task10 정답 공개 확인」 1 응시자3 2 17 / 나머지 3곳은 행 없음
    - 같은 응시를 Supabase MCP로 DB에서 계산한 값(직전에 실행): 82(82.395149초), 56(56.954555초), 228(228.040913초), 17(17.684774초). 모두 같음
    - 지금 DB의 실제 응시에는 0.001초 경계에 걸리는 것이 없어, 이 확인은 고친 뒤에도 값이 바뀌지 않았음을 보이는 것임. 경계에 걸리는 경우는 위 시험과 임시 확인으로 보임

## Task 11 리뷰어 지적의 처리(공고 3.3절 3번)

- 2026-12-07 `security-reviewer`와 `rule-auditor`로 전체 코드를 점검함. 지적마다 직접 실행하거나 공고 원문과 맞춰 본 결과와 받아들였는지를 적음
- 「확인함」은 이 세션에서 명령이나 화면으로 실행한 것만 씀. 코드만 읽은 것은 「코드 읽기」로 적음

| 지적(리뷰어) | 직접 확인한 것 | 받아들였는지와 근거 | 고친 커밋 |
|---|---|---|---|
| 걸린 시간 정밀도(rule-auditor) | 사례 7의 나. | 받아들임. 공고 2.2절 6번과 다름 | `9bffce1` |
| 승인 20개 상한(rule-auditor) | 공고 102행 「그 대회에서 승인한 문항 수가 5개 이상 20개 이하일 때만 응시를 시작할 수 있음」. TEST-PLAN R-41은 「21개 대회에서 응시 시작 → 막힘」. 고친 뒤 배포 `cc35d0f`(Task 11 Step 4): 출제자1이 대회 「Task11 승인 21개 확인」에서 21번 모두 「승인했습니다」(2026-12-07T09:02:34Z). 시작 뒤 응시자1의 `start-attempt` → 「막힘: 승인한 문항이 5개 이상 20개 이하일 때만 응시할 수 있습니다(지금 21개)」(09:11:48Z). DB 응시 0개(09:12:03Z) | 받아들임. 공고는 응시 시작만 제한함. 21번째 승인을 막으면 R-41을 시험할 수 없음. 상한은 PLAN Task 7에서 사용자에게 알리고 정했던 것이라 틀린 사례로 적지 않음 | `5f5f73d` |
| 제출 뒤 응시 화면의 결과가 「제출: 점수 N점(이미 제출함)」(rule-auditor) | 2026-12-07T08:21:37Z 배포 `a491c84`, 응시자1의 대회 「Task9 응시 확인」 응시 화면: 「제출: 점수 0점(이미 제출함)」, 제출 단추 없음 | 받아들임. 제출 단추를 숨겨 공고 2.4절에는 맞지만, 다시 낸 것이 접수된 것처럼 읽힐 수 있어 「막힘」으로 시작하게 바꿈. 고친 뒤 2026-12-07T08:43:42Z 배포 `d4492d7` 같은 화면: `result` 「막힘: 이미 제출함. 제출한 답안은 고칠 수 없습니다(점수 0점)」, 제출 단추 0개, 응시 문항 0개, `my-answers-link` 1개 | `edf0932` |
| AI 초안 저장 실패 가지에 손 입력 안내가 없음(rule-auditor) | 코드 읽기(`lib/server/actions/question.ts` AI 초안의 DB 오류 가지가 「실패: 저장하지 못했습니다」만 돌려줌). 실제로 DB 오류를 일으켜 보지는 않음 | 받아들임. 공고 2.5절 2번, 3.1.1 ⑧은 실패하면 손으로 넣는 칸을 안내하라고 함. 출제 화면이 서버 액션 오류로 오류 화면이 되는 경우도 함께 막음 | `edf0932` |
| `result`가 「실패」로 시작하는 입력·저장 오류가 PRD R-83 (도출)과 다름(rule-auditor) | 공고 251~257행: 네 경우(제출, 지각, 막힘, AI 초안 실패)의 첫 낱말만 정하고 「첫 낱말 뒤의 부호와 그 뒤의 설명은 채점에서 확인하지 않음」 | 코드는 두고 PRD 문장을 좁힘(성공 글만 넷 가운데 어느 낱말로도 시작하지 않음) | 문서 커밋 |
| 로그인 쿠키가 HttpOnly가 아님(security-reviewer) | 배포 앱 콘솔에서 `document.cookie`로 `sb-` 쿠키 2609자를 읽음(응시자1, 2026-12-07 Task 11 Step 2) | 받아들임. 웹 앱이 일반적으로 지켜야 할 보안 수칙(공고 3.1.1). 고친 뒤 확인: ① 2026-12-07T08:43Z 배포 `d4492d7`의 깃허브 로그인 액션을 `curl`로 보냄. `Set-Cookie` 3개 모두 `Secure; HttpOnly; SameSite=lax` ② 사용자가 앱 안 브라우저에서 로그아웃하고 응시자1로 다시 로그인함(DB `last_sign_in_at` 08:46:11Z). 08:46:17Z 콘솔의 `document.cookie`에 쿠키 0개. 08:46:28Z 내 답안 화면이 로그인 상태로 보임(`my-score` 0, `my-answer-row` 5개) | `1fab8c5` |
| 보안 머리글이 없음(security-reviewer) | 배포 앱 `curl -sI`: `Strict-Transport-Security`만 있음(Vercel이 붙임) | 받아들임. 고친 뒤 2026-12-07T08:43:11Z 배포 `d4492d7` 첫 화면 `curl -sI`: `Content-Security-Policy: frame-ancestors 'none'`, `Permissions-Policy`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` | `1fab8c5` |
| `.claude/dev-ai-fail.env`가 추적됨(security-reviewer) | 칸 이름만 봄(값은 가림). 파일 첫 줄 「진짜 키가 아님」. Task 11 Step 6 검색에서 `sk-or-` 뒤 8자 이상인 글 0개 | 파일은 그대로 둠(AI 실패 시험용 가짜 키). `.gitignore`에 `*.env`를 더해 앞으로 실수를 막음 | `1fab8c5` |
| 응시 화면의 `result`가 처음에 비어 있음(rule-auditor) | 코드 읽기 | 받아들이지 않음. 공고가 요구하지 않음 | 없음 |
| 승인 뒤 자료 바꾸기를 서버만 막음(rule-auditor) | 코드 읽기 | 받아들이지 않음. 접근 방식 C에서 DB에 쓰는 길은 서버뿐이고, 공고 2.4절은 「서버나 DB」가 막으라고 함 | 없음 |
| `my-answer-row` 안의 문항 본문에 금지 낱말이 들어갈 수 있음(rule-auditor) | 코드 읽기 | 받아들이지 않음. 본문과 선택지는 출제자가 쓴 글임. 채점 프로그램이 문항 본문으로 행을 찾을 수 있어 본문을 행 안에 둠 | 없음 |
| 정답 공개 판정을 Vercel 서버 시계로 함(rule-auditor) | 코드 읽기 | 받아들이지 않음. 공고 2.2절 5번 「서버 시각을 기준으로 함」에 맞음(PRD에서 정함) | 없음 |
| 깃허브 로그인 뒤 돌아갈 주소를 `host` 머리글로 만듦(security-reviewer) | 2026-12-07T08:41:27Z 배포 `a491c84`의 깃허브 로그인 액션에 `curl`로 직접 보냄. 머리글 없음과 `X-Forwarded-Host: evil.example` 모두 `redirect_to=https%3A%2F%2Fquiz-contest-coral.vercel.app%2Fauth%2Fcallback`. `Host: evil.example`은 `HTTP/1.1 404 Not Found` | 받아들이지 않음. 배포 앱에서는 보낸 머리글로 돌아갈 주소를 바꿀 수 없었음 | 없음 |
| 문항 100개 상한(rule-auditor), 대회 목록 1000개에서 잘림, 로그인 429도 「비밀번호가 맞지 않습니다」, AI 호출 횟수 상한 없음(security-reviewer) | 코드 읽기 | 받아들이지 않음. 공고 규칙이나 채점(계정 5개, AI 단추 1회)에 닿지 않음 | 없음 |
| 제출과 답 저장이 거의 같은 순간에 겹칠 때 T7이 응시 행을 잠그지 않음(security-reviewer) | 코드 읽기 | 받아들이지 않음. DB 함수를 바꿔야 하고, 응시 화면은 제출을 누르면 더 저장하지 않음. 제출 함수(`qz_submit_attempt`)가 답안을 한 트랜잭션에서 다시 씀 | 없음 |
| 승인 근거와 승인 수를 DB가 다시 보지 않음(security-reviewer) | 코드 읽기 | 받아들이지 않음. 승인 조건은 서버 액션과 DB T8이 봄. 승인 수 상한은 위에서 뺌 | 없음 |
