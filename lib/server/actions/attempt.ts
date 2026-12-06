'use server'

// 응시 서버 액션(공고 2.2절 3~5번·8번, 2.6.6, 설계 7.4항)
// 서버 액션은 누구나 직접 부를 수 있으므로, 액션마다 처음에 로그인과 역할을 다시 검사함(설계 6장)
// 응시 번호(attemptId)는 받지 않음. 대회 번호와 로그인한 사용자로 자기 응시를 DB에서 찾음(Review Focus 2)
// DB도 한 번 더 막음: T5(응시 시작), T6(응시 수정·삭제), T7(답안), qz_submit_attempt(제출·지각·점수), qz_increment_leave(화면 이탈)
import { redirect } from 'next/navigation'
import { adminClient } from '../supabase-admin'
import { getViewer, type ActionResult } from '../auth'
import { findOwnAttempt, type OwnAttempt } from '../queries'
import { isUuid } from '../../rules/contest'
import { makeLayout, toOriginalChoice, type Layout } from '../../rules/shuffle'
import { parseLayout, startWindow, submitResult, toSubmitAnswers } from '../../rules/attempt'
import { MAX_APPROVED, MIN_APPROVED } from '../../rules/question'

const NOT_PLAYER = '막힘: 응시자만 응시할 수 있습니다'
const NO_CONTEST = '막힘: 없는 대회입니다'
const NO_ATTEMPT = '막힘: 이 대회에 응시를 시작하지 않았습니다'
const ALREADY_ATTEMPTED = '막힘: 이미 응시함. 한 대회에 한 번만 응시할 수 있습니다'
const ALREADY_SUBMITTED = '막힘: 이미 제출함. 제출한 답안은 고칠 수 없습니다'
const FAILED = '실패: 처리하지 못했습니다. 잠시 뒤 다시 하세요'

type PlayerCheck = { ok: true; userId: string } | { ok: false; result: string }
type OpenCheck = { ok: true; userId: string; attempt: OwnAttempt; layout: Layout } | { ok: false; result: string }

// 로그인 → 역할을 정함 → 응시자
async function requirePlayer(): Promise<PlayerCheck> {
  const viewer = await getViewer()
  if (!viewer) return { ok: false, result: '막힘: 로그인이 필요합니다' }
  if (!viewer.profile) return { ok: false, result: '막힘: 역할을 먼저 정하세요' }
  if (viewer.profile.role !== 'player') return { ok: false, result: NOT_PLAYER }
  return { ok: true, userId: viewer.userId }
}

// 응시자 → 이 대회의 자기 응시가 있음 → 미제출. 하나라도 아니면 「막힘」
async function ownOpenAttempt(contestId: unknown): Promise<OpenCheck> {
  const p = await requirePlayer()
  if (!p.ok) return p
  if (typeof contestId !== 'string' || !isUuid(contestId)) return { ok: false, result: NO_ATTEMPT }
  let attempt: OwnAttempt | null
  try {
    attempt = await findOwnAttempt(contestId, p.userId)
  } catch {
    return { ok: false, result: FAILED }
  }
  if (!attempt) return { ok: false, result: NO_ATTEMPT }
  if (attempt.submitted_at) return { ok: false, result: ALREADY_SUBMITTED }
  const layout = parseLayout(attempt.layout)
  if (!layout) return { ok: false, result: FAILED }
  return { ok: true, userId: p.userId, attempt, layout }
}

// start-attempt. 새 응시를 만들고 응시 화면으로 보냄
// 이미 미제출 응시가 있으면 새로 만들지 않고 그 응시로 보냄(이어 풀기, 2.2절 4번). 제출했으면 「막힘」
export async function startAttempt(contestId: string): Promise<ActionResult> {
  const p = await requirePlayer()
  if (!p.ok) return { result: p.result }
  if (typeof contestId !== 'string' || !isUuid(contestId)) return { result: NO_CONTEST }

  const { data, error } = await adminClient()
    .from('qz_contests')
    .select('id, starts_at, ends_at')
    .eq('id', contestId)
    .maybeSingle()
  if (error) return { result: FAILED }
  if (!data) return { result: NO_CONTEST }
  const contest = data as { id: string; starts_at: string; ends_at: string }

  let existing: OwnAttempt | null
  try {
    existing = await findOwnAttempt(contest.id, p.userId)
  } catch {
    return { result: FAILED }
  }
  if (existing?.submitted_at) return { result: ALREADY_ATTEMPTED }
  if (existing) redirect(`/contests/${contest.id}/attempt`)

  // 서버 시각으로 먼저 봄. 최종 판정은 DB의 now()(T5)
  const phase = startWindow(new Date(contest.starts_at), new Date(contest.ends_at), new Date())
  if (phase === 'before') return { result: '막힘: 아직 시작하지 않은 대회입니다. 시작 시각부터 응시할 수 있습니다' }
  if (phase === 'ended') return { result: '막힘: 끝난 대회입니다. 종료 시각 전에만 응시를 시작할 수 있습니다' }

  const { data: qs, error: qError } = await adminClient()
    .from('qz_questions')
    .select('id')
    .eq('contest_id', contest.id)
    .eq('approved', true)
  if (qError) return { result: FAILED }
  const ids = ((qs ?? []) as Array<{ id: string }>).map((q) => q.id)
  if (ids.length < MIN_APPROVED || ids.length > MAX_APPROVED) {
    return {
      result: `막힘: 승인한 문항이 ${MIN_APPROVED}개 이상 ${MAX_APPROVED}개 이하일 때만 응시할 수 있습니다(지금 ${ids.length}개)`,
    }
  }

  // 문항 순서와 선택지 순서는 서버가 crypto 난수로 섞음(2.2절 7번). started_at은 DB가 now()로 정함(T5)
  const { error: insError } = await adminClient()
    .from('qz_attempts')
    .insert({ contest_id: contest.id, player_id: p.userId, layout: makeLayout(ids) })
  if (insError) {
    // 23505: (contest_id, player_id) 유일 제약. 시작 단추를 빠르게 두 번 누른 경우 먼저 만든 응시로 보냄
    if (insError.code === '23505') {
      let again: OwnAttempt | null
      try {
        again = await findOwnAttempt(contest.id, p.userId)
      } catch {
        return { result: FAILED }
      }
      if (again && !again.submitted_at) redirect(`/contests/${contest.id}/attempt`)
      return { result: ALREADY_ATTEMPTED }
    }
    // P0001: 트리거 T5가 DB 시각으로 다시 판정해 거부함(예: 그 사이 종료 시각이 지남)
    if (insError.code === 'P0001') {
      return { result: '막힘: DB가 응시 시작을 거부했습니다. 진행 중인 대회이고 승인한 문항이 5~20개일 때만 응시할 수 있습니다' }
    }
    return { result: FAILED }
  }
  redirect(`/contests/${contest.id}/attempt`)
}

// 답을 고를 때마다 저장함(새로 고침해도 남게 함). position은 화면 자리 번호(1~4)
// 서버가 layout으로 섞기 전 번호로 바꿔 저장함. 제한 시간이 지났어도 미제출이면 저장함(2.2절 5번, 12/4 보완)
export async function saveChoice(contestId: string, questionId: string, position: number): Promise<ActionResult> {
  const o = await ownOpenAttempt(contestId)
  if (!o.ok) return { result: o.result }
  if (typeof questionId !== 'string') return { result: '막힘: 이 응시의 문항이 아닙니다' }
  const original = toOriginalChoice(o.layout, questionId, position)
  if (original === null) return { result: '막힘: 이 응시의 문항이나 선택지가 아닙니다' }

  const { error } = await adminClient()
    .from('qz_responses')
    .upsert({ attempt_id: o.attempt.id, question_id: questionId, choice: original }, { onConflict: 'attempt_id,question_id' })
  // P0001: T7이 거부함(그 사이 제출함)
  if (error) return { result: error.code === 'P0001' ? ALREADY_SUBMITTED : FAILED }
  return { result: '답을 저장했습니다' }
}

// submit-answers. 고른 답 전체를 받아 DB 함수가 한 트랜잭션에서 답안 저장, 제출 시각, 지각 판정, 점수 계산을 함
// 지각 판정은 DB의 now() - started_at > 5분(2.2절 5번). 종료 시각은 보지 않음(제한 시간 안이면 종료 뒤에도 제출, R-48)
export async function submitAttempt(
  contestId: string,
  answers: Array<{ questionId: string; position: number }>,
): Promise<ActionResult> {
  const o = await ownOpenAttempt(contestId)
  if (!o.ok) return { result: o.result }

  const { data, error } = await adminClient().rpc('qz_submit_attempt', {
    p_attempt_id: o.attempt.id,
    p_player_id: o.userId,
    p_answers: toSubmitAnswers(o.layout, answers),
  })
  if (error) {
    // 두 번 빠르게 눌러 다른 요청이 먼저 제출한 경우
    if (error.code === 'P0001' && error.message.includes('이미 제출함')) return { result: ALREADY_SUBMITTED }
    return { result: FAILED }
  }
  const row = (Array.isArray(data) ? data[0] : data) as { score: number; is_late: boolean } | undefined
  if (!row) return { result: FAILED }
  return { result: submitResult(row.score, row.is_late) }
}

// 응시 화면을 벗어날 때마다 1번 부름. 늘어난 횟수를 돌려줌(2.2절 8번)
// 횟수를 줄이거나 정하는 액션은 없음. DB 함수는 자기 응시이고 미제출일 때만 1 늘림(T6은 줄이는 것을 막음)
export async function recordLeave(contestId: string): Promise<{ count: number } | ActionResult> {
  const o = await ownOpenAttempt(contestId)
  if (!o.ok) return { result: o.result }
  const { data, error } = await adminClient().rpc('qz_increment_leave', {
    p_attempt_id: o.attempt.id,
    p_player_id: o.userId,
  })
  if (error) return { result: error.code === 'P0001' ? ALREADY_SUBMITTED : FAILED }
  return { count: Number(data) }
}
