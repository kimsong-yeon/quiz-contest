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
