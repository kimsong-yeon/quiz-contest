// 내 답안(공고 2.3절 2~3번, 2.6.7, 설계 7.5항)과 응시 목록의 상태(2.2절 8번, 설계 8장 S9). 서버와 시험이 함께 씀
// 정답 번호는 정답 공개 시각 뒤에만 DB에서 읽고, 이 함수도 revealed가 false이면 정답 글과 맞고 틀림을 내보내지 않음
import type { Layout } from './shuffle'

// 정답 공개 시각 전에 my-answer-row 안에 두면 안 되는 낱말(2.6.7의 예)
export const FORBIDDEN_BEFORE_REVEAL = ['정답', '오답', '맞음', '틀림', '✓']

// 공개 전에도 행 안에 쓰는 고정 글. 위 낱말이 들어가지 않게 함(시험으로 확인)
export const MY_CHOICE_LABEL = '내가 고른 답'
export const NO_CHOICE = '고르지 않음'

// 서버가 DB에서 읽은 문항. correct_choice는 공개 뒤에만 읽음
export type AnswerQuestion = { id: string; body: string; choices: string[]; correct_choice?: number }

// 내 답안의 행 1개
// - myChoice: 고른 선택지 글(고르지 않았으면 null)
// - correctChoice, correct: 공개 뒤에만 채움. 공개 전에는 null
export type MyAnswerRow = {
  questionId: string
  body: string
  myChoice: string | null
  correctChoice: string | null
  correct: boolean | null
}

// 자기 응시의 layout 순서로 행을 만듦. layout의 문항을 찾지 못하면 null(부른 쪽이 오류로 다룸)
// responses의 choice는 섞기 전 번호(1~4). 이 응시에 없는 문항이나 1~4가 아닌 번호는 버림
export function myAnswerRows(
  layout: Layout,
  questions: AnswerQuestion[],
  responses: Array<{ question_id: string; choice: number }>,
  revealed: boolean,
): MyAnswerRow[] | null {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const chosen = new Map<string, number>()
  for (const r of responses) {
    if (Number.isInteger(r.choice) && r.choice >= 1 && r.choice <= 4) chosen.set(r.question_id, r.choice)
  }
  const rows: MyAnswerRow[] = []
  for (const item of layout) {
    const q = byId.get(item.questionId)
    if (!q) return null
    const mine = chosen.get(item.questionId)
    const answer = revealed && typeof q.correct_choice === 'number' ? q.correct_choice : null
    rows.push({
      questionId: item.questionId,
      body: q.body,
      myChoice: mine === undefined ? null : (q.choices[mine - 1] ?? null),
      correctChoice: answer === null ? null : (q.choices[answer - 1] ?? null),
      correct: answer === null ? null : mine === answer,
    })
  }
  return rows
}

// 응시 목록(출제자 화면)의 상태 글
export function attemptStatus(a: { submitted_at: string | null; is_late: boolean | null }): string {
  if (a.submitted_at === null) return '응시 중(미제출)'
  return a.is_late === true ? '지각 제출' : '제출'
}
