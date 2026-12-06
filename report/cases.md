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
