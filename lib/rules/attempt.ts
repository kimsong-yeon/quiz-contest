// 응시 규칙(공고 2.2절 3~5번·7~8번, 2.6.6, 설계 7.4항). 서버와 응시 화면, 시험이 함께 씀
// 최종 판정은 DB가 함: T5(응시 시작), T6(응시 수정), T7(답안), qz_submit_attempt(제출, 지각, 점수)
// 이 파일은 브라우저에서도 쓰므로 node 전용 모듈(crypto)을 불러오지 않음
import type { Layout } from './shuffle'
import { LIMIT_MS } from './time'

export const TIME_OVER = '제한 시간이 지났습니다. 지금 제출하면 지각(0점)입니다'

// DB의 layout(jsonb)을 읽음. 문항이 겹치거나 선택지 순서가 1~4의 순열이 아니면 null
export function parseLayout(raw: unknown): Layout | null {
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const out: Layout = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return null
    const { questionId, choiceOrder } = item as { questionId?: unknown; choiceOrder?: unknown }
    if (typeof questionId !== 'string' || seen.has(questionId)) return null
    if (!Array.isArray(choiceOrder) || choiceOrder.length !== 4) return null
    if ([...choiceOrder].sort().join() !== '1,2,3,4') return null
    seen.add(questionId)
    out.push({ questionId, choiceOrder: choiceOrder.map(Number) })
  }
  return out
}

// 화면 자리 순서(1~4)로 선택지 글을 늘어놓음. choices는 출제자가 넣은 순서
export function shownChoices(choices: string[], choiceOrder: number[]): string[] {
  return choiceOrder.map((original) => choices[original - 1] ?? '')
}

// 저장된 섞기 전 번호를 화면 자리 번호로 바꿈(고른 답을 다시 보일 때). 맞지 않으면 null
export function shownPosition(layout: Layout, questionId: string, original: number): number | null {
  const item = layout.find((x) => x.questionId === questionId)
  if (!item) return null
  const i = item.choiceOrder.indexOf(original)
  return i < 0 ? null : i + 1
}

// 브라우저가 보낸 답(화면 자리 번호)을 DB 함수 qz_submit_attempt의 형식(섞기 전 번호)으로 바꿈
// 이 응시에 없는 문항, 1~4가 아닌 번호, 모양이 틀린 값은 버림. 같은 문항이 여러 번 오면 마지막 것만 씀
export function toSubmitAnswers(layout: Layout, raw: unknown): Array<{ question_id: string; choice: number }> {
  if (!Array.isArray(raw)) return []
  const picked = new Map<string, number>()
  for (const a of raw) {
    if (typeof a !== 'object' || a === null) continue
    const { questionId, position } = a as { questionId?: unknown; position?: unknown }
    if (typeof questionId !== 'string' || typeof position !== 'number') continue
    if (!Number.isInteger(position) || position < 1 || position > 4) continue
    const item = layout.find((x) => x.questionId === questionId)
    if (!item) continue
    picked.delete(questionId) // 마지막 것이 맨 뒤에 오게 함
    picked.set(questionId, item.choiceOrder[position - 1])
  }
  return [...picked].map(([question_id, choice]) => ({ question_id, choice }))
}

// 제출 결과(공고 2.6.6: 제출은 「제출」, 지각은 「지각」으로 시작함)
export function submitResult(score: number, isLate: boolean): string {
  return isLate ? '지각: 0점(제한 시간이 지났음)' : `제출: 점수 ${score}점`
}

// 이미 제출한 응시의 응시 화면에 다시 들어왔을 때의 결과. 다시 내는 것은 금지한 동작이므로 「막힘」으로 시작함(공고 2.2절 4번, 2.4절)
// 12/7 Task 11 리뷰: 전에는 「제출: 점수 N점(이미 제출함)」이라 다시 낸 것이 접수된 것처럼 읽힐 수 있었음
export function alreadySubmittedResult(score: number, isLate: boolean): string {
  return `막힘: 이미 제출함. 제출한 답안은 고칠 수 없습니다(${isLate ? '지각 제출, 0점' : `점수 ${score}점`})`
}

// 응시 화면에 보이는 화면 이탈 횟수(공고 2.2절 8번의 예와 같은 글)
export function leaveMessage(count: number): string {
  return `응시 화면을 ${count}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.`
}

// 화면 이탈 판정(2.2절 8번). 응시 화면이 사건을 받을 때마다 부름
// - focus나 visible: 화면이 보이고 포커스도 있을 때(present)만 「돌아옴」으로 보고 그 시각(backAt)을 적음
// - blur(창이 포커스를 잃음)나 hidden(숨겨짐): 나가 있지 않았으면 「나감」으로 바꾸고 1번 셈
//   다만 돌아온 뒤 LEAVE_SETTLE_MS 안에 생긴 것은 세지 않음
// 12/6 배포 앱(Claude 앱 안 브라우저)에서 Alt+Tab으로 돌아올 때, 응시 화면이 포커스를 받고 0.01초 만에 다시 잃음
// - 숨겨진 채 받는 경우(사례 5)와 보이는 채 받는 경우(사례 6)가 있었고, 둘 다 1번 나간 것을 2번 셌음
export type LeaveEvent = 'blur' | 'hidden' | 'focus' | 'visible'
export type LeaveState = { away: boolean; backAt: number | null }
export const LEAVE_START: LeaveState = { away: false, backAt: null }
export const LEAVE_SETTLE_MS = 300
export function leaveStep(
  state: LeaveState,
  event: LeaveEvent,
  present: boolean,
  nowMs: number,
): { state: LeaveState; count: boolean } {
  if (event === 'focus' || event === 'visible') {
    return present ? { state: { away: false, backAt: nowMs }, count: false } : { state, count: false }
  }
  if (state.away) return { state, count: false }
  const bounced = state.backAt !== null && nowMs - state.backAt < LEAVE_SETTLE_MS
  return { state: { away: true, backAt: state.backAt }, count: !bounced }
}

// 남은 시간(밀리초). 시작 때부터 5분. 지나면 0
export function remainingMs(startedAtMs: number, nowMs: number): number {
  return Math.max(0, startedAtMs + LIMIT_MS - nowMs)
}

// 남은 시간 글. 초는 올림(0.5초가 남았으면 1초). 0이면 지각 안내
export function formatRemaining(ms: number): string {
  if (ms <= 0) return TIME_OVER
  const total = Math.ceil(ms / 1000)
  return `${Math.floor(total / 60)}분 ${String(total % 60).padStart(2, '0')}초`
}

// 응시를 시작할 수 있는 때: 시작 시각 이상, 종료 시각 미만(DB T5와 같은 경계)
export function startWindow(startsAt: Date, endsAt: Date, now: Date): 'before' | 'open' | 'ended' {
  if (now.getTime() < startsAt.getTime()) return 'before'
  if (now.getTime() >= endsAt.getTime()) return 'ended'
  return 'open'
}
