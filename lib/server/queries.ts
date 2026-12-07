import 'server-only'

// 화면을 만들 때 읽는 함수. 설계 6장 표에 있는 열만 꺼내 돌려줌(표에 없는 열은 보내지 않음)
// qz_ 테이블은 secret 키(adminClient)로만 읽으므로, 누가 무엇을 받는지는 여기서 정함
import { adminClient } from './supabase-admin'
import type { Profile } from './auth'
import { contestAudience, isUuid, type Audience } from '../rules/contest'
import { alreadySubmittedResult, parseLayout, shownChoices, shownPosition } from '../rules/attempt'
import { isRevealed, revealAt } from '../rules/time'
import { leaderboardRows, type FinishedAttempt, type LeaderboardRow } from '../rules/ranking'
import { attemptStatus, myAnswerRows, type AnswerQuestion, type MyAnswerRow } from '../rules/results'

// 대회 이름, 시작·종료 시각: 외부인을 포함해 모두에게 보냄
export type ContestSummary = { id: string; title: string; starts_at: string; ends_at: string }

// 문항 전체(정답, 판단 기준, 근거 포함): 그 대회의 출제자에게만 보냄
export type SetterQuestion = {
  id: string
  body: string
  choices: string[]
  correct_choice: number
  approved: boolean
  criterion: string
  evidence: string
  evidence_source: string
  origin: 'manual' | 'ai'
}

// 자료, 자료 출처, 문항: 그 대회의 출제자에게만 보냄
export type ContestSetterData = { source_text: string; source_origin: string; questions: SetterQuestion[] }

// 응시자 자기의 응시 상태: 없음, 진행 중(미제출), 제출함. 대회 화면의 시작·이어 풀기 단추를 고르는 데 씀
export type PlayerAttemptState = 'none' | 'open' | 'submitted'

export type ContestView = {
  contest: ContestSummary
  audience: Audience
  // 시작 시각이 지났는지(화면 표시용). 막는 판정은 서버 액션과 DB의 now()가 함
  started: boolean
  setterData: ContestSetterData | null
  // 응시자에게만 채움. 다른 사람에게는 null
  playerAttempt: PlayerAttemptState | null
}

// 응시 화면의 문항 하나. 정답 번호, 판단 기준, 근거는 넣지 않음(설계 6장)
// choices는 이 응시의 layout 순서(화면 자리 1~4)로 늘어놓은 글. selected는 고른 답의 화면 자리 번호
export type AttemptQuestion = { questionId: string; body: string; choices: string[]; selected: number | null }

export type AttemptView =
  | { kind: 'blocked'; contest: ContestSummary; result: string }
  | { kind: 'submitted'; contest: ContestSummary; result: string }
  | {
      kind: 'open'
      contest: ContestSummary
      questions: AttemptQuestion[]
      startedAt: string
      leaveCount: number
    }

// 응시자 자기의 응시(대회 번호와 로그인한 사용자로 찾음). 응시 번호는 화면에서 받지 않음
export type OwnAttempt = {
  id: string
  started_at: string
  submitted_at: string | null
  score: number | null
  is_late: boolean | null
  leave_count: number
  layout: unknown
}

export async function findOwnAttempt(contestId: string, playerId: string): Promise<OwnAttempt | null> {
  const { data, error } = await adminClient()
    .from('qz_attempts')
    .select('id, started_at, submitted_at, score, is_late, leave_count, layout')
    .eq('contest_id', contestId)
    .eq('player_id', playerId)
    .maybeSingle()
  if (error) throw new Error('응시를 읽지 못함')
  return (data as OwnAttempt | null) ?? null
}

// 첫 화면의 대회 목록. 시작 시각이 늦은 대회가 위에 옴
export async function listContests(): Promise<ContestSummary[]> {
  const { data, error } = await adminClient()
    .from('qz_contests')
    .select('id, title, starts_at, ends_at')
    .order('starts_at', { ascending: false })
  // DB 오류 원문은 화면에 보이지 않음(설계 10장)
  if (error) throw new Error('대회 목록을 읽지 못함')
  return (data ?? []) as ContestSummary[]
}

// 대회 화면. 없는 대회면 null
// setter_id는 보는 사람을 가리는 데만 쓰고 돌려주지 않음
export async function getContestView(
  contestId: string,
  viewer: { userId: string; profile: Profile | null } | null,
): Promise<ContestView | null> {
  if (!isUuid(contestId)) return null

  const { data, error } = await adminClient()
    .from('qz_contests')
    .select('id, title, starts_at, ends_at, setter_id')
    .eq('id', contestId)
    .maybeSingle()
  if (error) throw new Error('대회를 읽지 못함')
  if (!data) return null

  const row = data as ContestSummary & { setter_id: string }
  const audience = contestAudience(viewer, row.setter_id)
  const contest: ContestSummary = {
    id: row.id,
    title: row.title,
    starts_at: row.starts_at,
    ends_at: row.ends_at,
  }
  const started = new Date(row.starts_at).getTime() <= Date.now()
  if (audience === 'player' && viewer) {
    const attempt = await findOwnAttempt(contestId, viewer.userId)
    const playerAttempt: PlayerAttemptState = !attempt ? 'none' : attempt.submitted_at ? 'submitted' : 'open'
    return { contest, audience, started, setterData: null, playerAttempt }
  }
  if (audience !== 'owner') return { contest, audience, started, setterData: null, playerAttempt: null }

  // 그 대회의 출제자일 때만 자료와 문항을 DB에서 꺼냄
  const { data: src, error: srcError } = await adminClient()
    .from('qz_contests')
    .select('source_text, source_origin')
    .eq('id', contestId)
    .single()
  if (srcError) throw new Error('대회 자료를 읽지 못함')
  const { data: qs, error: qError } = await adminClient()
    .from('qz_questions')
    .select('id, body, choices, correct_choice, approved, criterion, evidence, evidence_source, origin')
    .eq('contest_id', contestId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true })
  if (qError) throw new Error('문항을 읽지 못함')
  const s = src as { source_text: string; source_origin: string }
  return {
    contest,
    audience,
    started,
    setterData: { source_text: s.source_text, source_origin: s.source_origin, questions: (qs ?? []) as SetterQuestion[] },
    playerAttempt: null,
  }
}

// 응시 화면(S6). 없는 대회면 null. 로그인과 역할은 page.tsx가 먼저 봄
// 자기 응시가 있는 응시자에게만 문항을 보냄. 제한 시간이나 종료 시각이 지났어도 미제출이면 문항을 보냄(2.2절 5번, 12/4 보완)
export async function getAttemptView(contestId: string, viewer: { userId: string; profile: Profile }): Promise<AttemptView | null> {
  if (!isUuid(contestId)) return null
  const { data, error } = await adminClient()
    .from('qz_contests')
    .select('id, title, starts_at, ends_at')
    .eq('id', contestId)
    .maybeSingle()
  if (error) throw new Error('대회를 읽지 못함')
  if (!data) return null
  const contest = data as ContestSummary

  if (viewer.profile.role !== 'player') {
    return { kind: 'blocked', contest, result: '막힘: 응시자만 볼 수 있는 화면입니다' }
  }
  const attempt = await findOwnAttempt(contestId, viewer.userId)
  if (!attempt) return { kind: 'blocked', contest, result: '막힘: 이 대회에 응시를 시작하지 않았습니다' }
  if (attempt.submitted_at) {
    return { kind: 'submitted', contest, result: alreadySubmittedResult(attempt.score ?? 0, attempt.is_late === true) }
  }

  const layout = parseLayout(attempt.layout)
  if (!layout) throw new Error('문항 배치를 읽지 못함')
  const ids = layout.map((x) => x.questionId)
  // 본문과 선택지만 읽음. 정답 번호(correct_choice)는 읽지도 않음
  const { data: qs, error: qError } = await adminClient()
    .from('qz_questions')
    .select('id, body, choices')
    .eq('contest_id', contestId)
    .in('id', ids)
  if (qError) throw new Error('문항을 읽지 못함')
  const { data: rs, error: rError } = await adminClient()
    .from('qz_responses')
    .select('question_id, choice')
    .eq('attempt_id', attempt.id)
  if (rError) throw new Error('답안을 읽지 못함')

  const byId = new Map(((qs ?? []) as Array<{ id: string; body: string; choices: string[] }>).map((q) => [q.id, q]))
  const chosen = new Map(((rs ?? []) as Array<{ question_id: string; choice: number }>).map((r) => [r.question_id, r.choice]))
  const questions: AttemptQuestion[] = []
  for (const item of layout) {
    const q = byId.get(item.questionId)
    if (!q) throw new Error('응시의 문항을 찾지 못함')
    const original = chosen.get(item.questionId)
    questions.push({
      questionId: item.questionId,
      body: q.body,
      choices: shownChoices(q.choices, item.choiceOrder),
      selected: original === undefined ? null : shownPosition(layout, item.questionId, original),
    })
  }
  return { kind: 'open', contest, questions, startedAt: attempt.started_at, leaveCount: attempt.leave_count }
}

// 대회 하나(이름, 시각, 출제자 번호). setter_id는 보는 사람을 가리는 데만 쓰고 화면에 보내지 않음
async function readContest(contestId: string): Promise<(ContestSummary & { setter_id: string }) | null> {
  if (!isUuid(contestId)) return null
  const { data, error } = await adminClient()
    .from('qz_contests')
    .select('id, title, starts_at, ends_at, setter_id')
    .eq('id', contestId)
    .maybeSingle()
  if (error) throw new Error('대회를 읽지 못함')
  return (data as (ContestSummary & { setter_id: string }) | null) ?? null
}

function summary(row: ContestSummary): ContestSummary {
  return { id: row.id, title: row.title, starts_at: row.starts_at, ends_at: row.ends_at }
}

// 응시자 번호 → 표시 이름. 이메일은 읽지 않음(qz_profiles에 이메일 열이 없음)
async function readNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await adminClient().from('qz_profiles').select('user_id, display_name').in('user_id', ids)
  if (error) throw new Error('이름을 읽지 못함')
  return new Map(((data ?? []) as Array<{ user_id: string; display_name: string }>).map((p) => [p.user_id, p.display_name]))
}

// S7 내 답안. 없는 대회면 null. 로그인과 역할은 page.tsx가 먼저 봄(requireProfile)
// - 자기 응시를 제출한 응시자에게만 보냄. 응시 번호는 화면에서 받지 않고 로그인한 사용자로 찾음(남의 답안은 볼 수 없음)
// - 정답 번호(correct_choice)는 정답 공개 시각(종료 + 5분)이 지난 뒤에만 DB에서 읽음. 시각은 이 서버의 시각으로 판정함
export type MyAnswersView =
  | { kind: 'blocked'; contest: ContestSummary; result: string }
  | {
      kind: 'ok'
      contest: ContestSummary
      score: number
      isLate: boolean
      revealed: boolean
      revealAt: string
      rows: MyAnswerRow[]
    }

export async function getMyAnswers(
  contestId: string,
  viewer: { userId: string; profile: Profile },
): Promise<MyAnswersView | null> {
  const row = await readContest(contestId)
  if (!row) return null
  const contest = summary(row)
  if (viewer.profile.role !== 'player') {
    return { kind: 'blocked', contest, result: '막힘: 응시자만 볼 수 있는 화면입니다' }
  }
  const attempt = await findOwnAttempt(contestId, viewer.userId)
  if (!attempt) return { kind: 'blocked', contest, result: '막힘: 이 대회에 응시하지 않았습니다' }
  if (!attempt.submitted_at) {
    return { kind: 'blocked', contest, result: '막힘: 답안을 제출한 뒤에 볼 수 있습니다' }
  }

  const endsAt = new Date(contest.ends_at)
  const revealed = isRevealed(endsAt, new Date())
  const layout = parseLayout(attempt.layout)
  if (!layout) throw new Error('문항 배치를 읽지 못함')
  const ids = layout.map((x) => x.questionId)
  const { data: qs, error: qError } = await adminClient()
    .from('qz_questions')
    .select(revealed ? 'id, body, choices, correct_choice' : 'id, body, choices')
    .eq('contest_id', contestId)
    .in('id', ids)
  if (qError) throw new Error('문항을 읽지 못함')
  const { data: rs, error: rError } = await adminClient()
    .from('qz_responses')
    .select('question_id, choice')
    .eq('attempt_id', attempt.id)
  if (rError) throw new Error('답안을 읽지 못함')

  const rows = myAnswerRows(
    layout,
    (qs ?? []) as unknown as AnswerQuestion[],
    (rs ?? []) as Array<{ question_id: string; choice: number }>,
    revealed,
  )
  if (!rows) throw new Error('응시의 문항을 찾지 못함')
  return {
    kind: 'ok',
    contest,
    score: attempt.score ?? 0,
    isLate: attempt.is_late === true,
    revealed,
    revealAt: revealAt(endsAt).toISOString(),
    rows,
  }
}

// S8 순위표. 외부인도 봄(2.3절 4번). 없는 대회면 null
// 제출했고 지각이 아닌 응시만 DB에서 읽고, 행마다 순위, 이름, 점수, 걸린 시간만 돌려줌
export async function getLeaderboard(contestId: string): Promise<{ contest: ContestSummary; rows: LeaderboardRow[] } | null> {
  const row = await readContest(contestId)
  if (!row) return null
  const { data, error } = await adminClient()
    .from('qz_attempts')
    .select('player_id, score, started_at, submitted_at, is_late')
    .eq('contest_id', contestId)
    .not('submitted_at', 'is', null)
    .eq('is_late', false)
  if (error) throw new Error('순위표를 읽지 못함')
  const attempts = (data ?? []) as FinishedAttempt[]
  const names = await readNames([...new Set(attempts.map((a) => a.player_id))])
  return { contest: summary(row), rows: leaderboardRows(attempts, names) }
}

// S9 응시 목록. 그 대회의 출제자에게만 보냄(2.2절 8번, 2.6.1). 없는 대회면 null
// 응시마다 이름, 상태, 시작 시각, 화면 이탈 횟수. 점수와 답안은 보내지 않음(설계 6장 표)
export type SetterAttemptRow = { name: string; status: string; startedAt: string; leaveCount: number }

export type AttemptsView =
  | { kind: 'blocked'; contest: ContestSummary; result: string }
  | { kind: 'ok'; contest: ContestSummary; rows: SetterAttemptRow[] }

export async function getAttemptsForSetter(
  contestId: string,
  viewer: { userId: string; profile: Profile },
): Promise<AttemptsView | null> {
  const row = await readContest(contestId)
  if (!row) return null
  const contest = summary(row)
  if (contestAudience(viewer, row.setter_id) !== 'owner') {
    return { kind: 'blocked', contest, result: '막힘: 권한 없음(이 대회를 연 출제자만 볼 수 있습니다)' }
  }
  const { data, error } = await adminClient()
    .from('qz_attempts')
    .select('player_id, started_at, submitted_at, is_late, leave_count')
    .eq('contest_id', contestId)
    .order('started_at', { ascending: true })
  if (error) throw new Error('응시 목록을 읽지 못함')
  const attempts = (data ?? []) as Array<{
    player_id: string
    started_at: string
    submitted_at: string | null
    is_late: boolean | null
    leave_count: number
  }>
  const names = await readNames([...new Set(attempts.map((a) => a.player_id))])
  return {
    kind: 'ok',
    contest,
    rows: attempts.map((a) => ({
      name: names.get(a.player_id) ?? '(이름 없음)',
      status: attemptStatus(a),
      startedAt: a.started_at,
      leaveCount: a.leave_count,
    })),
  }
}
