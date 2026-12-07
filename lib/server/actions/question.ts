'use server'

// 자료 저장, 문항 저장, 승인 서버 액션(공고 2.2절 1~3번, 2.5절, 2.6.4, 2.6.5, 설계 7.2항)
// 서버 액션은 누구나 직접 부를 수 있으므로, 액션마다 처음에 로그인, 역할, 대회 주인, 시작 전인지를 DB에서 다시 확인함
// 화면에서 넘어온 contestId, questionId는 믿지 않음. 그 번호의 대회 주인이 로그인한 사람인지 DB에서 봄(설계 6장)
// DB도 한 번 더 막음: T3(시작한 대회의 자료), T4(시작한 대회의 문항, 승인한 채로 넣기), T8(승인 조건)
import { revalidatePath } from 'next/cache'
import { adminClient } from '../supabase-admin'
import { getViewer, type ActionResult } from '../auth'
import { isUuid } from '../../rules/contest'
import { checkApprovable, checkStructure, norm } from '../../rules/approval'
import { AiDraftError, generateDrafts } from '../openrouter'
import {
  MAX_QUESTIONS,
  missingEvidence,
  parseSourceInput,
  questionFromForm,
  type SourceInput,
} from '../../rules/question'

const NOT_OWNER = '막힘: 자기가 연 대회만 고칠 수 있습니다'
const NOT_OWN_QUESTION = '막힘: 자기가 연 대회의 문항만 승인할 수 있습니다'
const STARTED = '막힘: 시작한 대회의 자료와 문항은 고칠 수 없습니다'
const SAVE_FAILED = '실패: 저장하지 못했습니다. 잠시 뒤 다시 하세요'

type OwnContest = { id: string; setterId: string; sourceText: string; sourceOrigin: string }
type Checked = { ok: true; contest: OwnContest } | { ok: false; result: string }

// 로그인 → 출제자 → 그 대회의 주인 → 시작 전. 하나라도 아니면 「막힘」
async function ownContestBeforeStart(contestId: unknown): Promise<Checked> {
  const viewer = await getViewer()
  if (!viewer) return { ok: false, result: '막힘: 로그인이 필요합니다' }
  if (!viewer.profile || viewer.profile.role !== 'setter') return { ok: false, result: '막힘: 출제자만 할 수 있습니다' }
  if (typeof contestId !== 'string' || !isUuid(contestId)) return { ok: false, result: NOT_OWNER }

  const { data, error } = await adminClient()
    .from('qz_contests')
    .select('id, setter_id, starts_at, source_text, source_origin')
    .eq('id', contestId)
    .maybeSingle()
  if (error) return { ok: false, result: SAVE_FAILED }
  const row = data as { id: string; setter_id: string; starts_at: string; source_text: string; source_origin: string } | null
  if (!row || row.setter_id !== viewer.userId) return { ok: false, result: NOT_OWNER }
  // 서버 시각으로 먼저 봄. 최종 판정은 DB의 now()(T3, T4)
  if (new Date(row.starts_at).getTime() <= Date.now()) return { ok: false, result: STARTED }
  return {
    ok: true,
    contest: { id: row.id, setterId: row.setter_id, sourceText: row.source_text, sourceOrigin: row.source_origin },
  }
}

// 자료를 씀. 이미 승인한 문항의 근거 문장이 새 자료에서 빠지면 쓰지 않음. 오류면 결과 글, 성공이면 null
async function writeSource(contest: OwnContest, input: Extract<SourceInput, { ok: true }>): Promise<string | null> {
  const { data: approved, error } = await adminClient()
    .from('qz_questions')
    .select('evidence')
    .eq('contest_id', contest.id)
    .eq('approved', true)
  if (error) return SAVE_FAILED
  const missing = missingEvidence(input.sourceText, (approved ?? []).map((q) => (q as { evidence: string }).evidence))
  if (missing.length > 0) {
    return `막힘: 승인한 문항 ${missing.length}개의 근거 문장이 새 자료에 없습니다. 자료를 바꾸지 않았습니다`
  }

  const { error: upError } = await adminClient()
    .from('qz_contests')
    .update({ source_text: input.sourceText, source_origin: input.sourceOrigin })
    .eq('id', contest.id)
    .eq('setter_id', contest.setterId)
  if (upError) return upError.code === 'P0001' ? STARTED : SAVE_FAILED
  return null
}

// source-save. 자료(source_text)와 자료 출처(source_origin)를 함께 저장함
export async function saveSource(contestId: string, form: FormData): Promise<ActionResult> {
  const own = await ownContestBeforeStart(contestId)
  if (!own.ok) return { result: own.result }

  const input = parseSourceInput(form.get('source_text'), form.get('source_origin'))
  if (!input.ok) return { result: input.result }

  const err = await writeSource(own.contest, input)
  if (err) return { result: err }
  revalidatePath(`/contests/${own.contest.id}`)
  return { result: '자료를 저장했습니다' }
}

// question-save. 문항을 초안(approved = false)으로 저장함(R-23)
// 자료 칸이 함께 왔고 저장된 자료와 다르면 자료도 먼저 저장함(공고 2.6.4: 문항 저장과 함께 저장되면 source-save가 없어도 됨)
export async function saveQuestion(contestId: string, form: FormData): Promise<ActionResult> {
  const own = await ownContestBeforeStart(contestId)
  if (!own.ok) return { result: own.result }
  const contest = own.contest

  const q = questionFromForm(form)
  const errors = checkStructure(q)
  if (errors.length > 0) return { result: `막힘: ${errors.join(' / ')}` }

  let sourceSaved = false
  if (form.has('source_text')) {
    const input = parseSourceInput(form.get('source_text'), form.get('source_origin') ?? contest.sourceOrigin)
    if (!input.ok) return { result: input.result }
    if (input.sourceText !== contest.sourceText || input.sourceOrigin !== contest.sourceOrigin) {
      const err = await writeSource(contest, input)
      if (err) return { result: err }
      sourceSaved = true
    }
  }

  const { count, error: countError } = await adminClient()
    .from('qz_questions')
    .select('id', { count: 'exact', head: true })
    .eq('contest_id', contest.id)
  if (countError) return { result: SAVE_FAILED }
  if ((count ?? 0) >= MAX_QUESTIONS) return { result: `막힘: 문항은 대회마다 ${MAX_QUESTIONS}개까지입니다` }

  // approved는 넣지 않음(기본값 false). 승인한 채로 넣는 것은 T4가 막음
  const { error } = await adminClient().from('qz_questions').insert({
    contest_id: contest.id,
    body: q.body,
    choices: q.choices,
    correct_choice: q.correct,
    criterion: q.criterion,
    evidence: q.evidence,
    evidence_source: q.evidenceSource,
    origin: 'manual',
  })
  if (error) {
    if (error.code === 'P0001') return { result: STARTED }
    if (error.code === '23514') return { result: '막힘: 입력이 길이 제한에 맞지 않습니다' }
    return { result: SAVE_FAILED }
  }
  revalidatePath(`/contests/${contest.id}`)
  return {
    result: sourceSaved
      ? '자료와 문항을 저장했습니다. 문항은 초안이며, 승인해야 대회에서 씁니다'
      : '문항을 초안으로 저장했습니다. 승인해야 대회에서 씁니다',
  }
}

// AI 초안 실패 글(공고 2.5절 2번, 2.6.4: 「실패」로 시작하고 손으로 넣는 칸을 안내함)
const aiFailed = (why: string) => `실패: ${why}. 아래 칸에 문항을 직접 넣어 주세요`

// ai-draft. 자료 칸의 지금 값으로 AI 초안을 만들어 origin = 'ai' 초안으로 저장함(설계 7.3항)
// 승인 조건은 여기서 보지 않음. 손으로 넣은 문항과 똑같이 승인할 때 검사함(공고 2.5절 3번)
// AI 초안이 만들어지지 않은 실패는 모두 「실패」로 시작하고 손으로 넣는 칸을 안내함(공고 2.5절 2번, 3.1.1 ⑧)
// - DB 읽기·쓰기 실패(SAVE_FAILED)도 손 입력 안내가 붙은 글로 바꿈(12/7 Task 11 리뷰)
// - 예상하지 못한 오류로 던져진 것도 잡아서 같은 글로 돌려줌
export async function aiDraft(contestId: string, form: FormData): Promise<ActionResult> {
  try {
    const r = await aiDraftSteps(contestId, form)
    return r.result === SAVE_FAILED ? { result: aiFailed('처리 중에 저장하지 못했습니다') } : r
  } catch {
    return { result: aiFailed('처리 중에 오류가 났습니다') }
  }
}

async function aiDraftSteps(contestId: string, form: FormData): Promise<ActionResult> {
  const own = await ownContestBeforeStart(contestId)
  if (!own.ok) return { result: own.result }
  const contest = own.contest

  // 1. 자료 칸이 함께 왔고 저장된 자료와 다르면 먼저 저장함(설계 7.3항 2번)
  let sourceText = contest.sourceText
  let sourceOrigin = contest.sourceOrigin
  if (form.has('source_text')) {
    const input = parseSourceInput(form.get('source_text'), form.get('source_origin') ?? contest.sourceOrigin)
    if (!input.ok) return { result: input.result }
    if (input.sourceText !== contest.sourceText || input.sourceOrigin !== contest.sourceOrigin) {
      const err = await writeSource(contest, input)
      if (err) return { result: err }
    }
    sourceText = input.sourceText
    sourceOrigin = input.sourceOrigin
  }
  if (sourceText === '') return { result: aiFailed('자료 칸이 비어 있어 AI 초안을 만들 수 없습니다') }

  const { count, error: countError } = await adminClient()
    .from('qz_questions')
    .select('id', { count: 'exact', head: true })
    .eq('contest_id', contest.id)
  if (countError) return { result: SAVE_FAILED }
  const room = MAX_QUESTIONS - (count ?? 0)
  if (room <= 0) return { result: `막힘: 문항은 대회마다 ${MAX_QUESTIONS}개까지입니다` }

  // 2. 오픈라우터를 부름(20초 제한). 실패하면 저장하지 않음
  let drafts
  try {
    drafts = await generateDrafts(sourceText)
  } catch (e) {
    return { result: aiFailed(e instanceof AiDraftError ? e.reason : 'AI 초안을 만들지 못했습니다') }
  }

  // 3. 손으로 넣은 문항과 같은 구조 검사(길이 포함)를 통과한 것만 저장함. 근거의 출처는 대회의 자료 출처
  const rows = drafts
    .map((d) => ({
      body: norm(d.body),
      choices: d.choices.map(norm),
      correct: d.correct,
      criterion: norm(d.criterion),
      evidence: norm(d.evidence),
      evidenceSource: sourceOrigin,
    }))
    .filter((q) => checkStructure(q).length === 0)
    .slice(0, room)
  if (rows.length === 0) return { result: aiFailed('AI가 만든 문항의 구조나 길이가 맞지 않습니다') }

  // approved는 넣지 않음(기본값 false). AI를 부르는 동안 대회가 시작했으면 T4가 막음
  const { error } = await adminClient()
    .from('qz_questions')
    .insert(
      rows.map((q) => ({
        contest_id: contest.id,
        body: q.body,
        choices: q.choices,
        correct_choice: q.correct,
        criterion: q.criterion,
        evidence: q.evidence,
        evidence_source: q.evidenceSource,
        origin: 'ai',
      })),
    )
  if (error) {
    if (error.code === 'P0001') return { result: STARTED }
    return { result: SAVE_FAILED }
  }
  revalidatePath(`/contests/${contest.id}`)
  return {
    result: `AI 초안 ${rows.length}개를 저장했습니다. 판단 기준, 근거 문장, 근거의 출처를 확인한 뒤 승인해야 대회에서 씁니다`,
  }
}

type QuestionRow = {
  id: string
  contest_id: string
  body: string
  choices: string[]
  correct_choice: number
  approved: boolean
  criterion: string
  evidence: string
  evidence_source: string
}

// question-approve. 숨은 입력 questionId의 문항을 승인함
// 그 문항의 대회 주인인지, 시작 전인지, 승인 조건(checkApprovable)을 지키는지 서버가 보고, DB(T4, T8)가 한 번 더 봄
export async function approveQuestion(form: FormData): Promise<ActionResult> {
  const viewer = await getViewer()
  if (!viewer) return { result: '막힘: 로그인이 필요합니다' }
  if (!viewer.profile || viewer.profile.role !== 'setter') return { result: '막힘: 출제자만 할 수 있습니다' }

  const questionId = form.get('questionId')
  if (typeof questionId !== 'string' || !isUuid(questionId)) return { result: NOT_OWN_QUESTION }

  const { data, error } = await adminClient()
    .from('qz_questions')
    .select('id, contest_id, body, choices, correct_choice, approved, criterion, evidence, evidence_source')
    .eq('id', questionId)
    .maybeSingle()
  if (error) return { result: SAVE_FAILED }
  const q = data as QuestionRow | null
  if (!q) return { result: NOT_OWN_QUESTION }

  const own = await ownContestBeforeStart(q.contest_id)
  if (!own.ok) return { result: own.result === NOT_OWNER ? NOT_OWN_QUESTION : own.result }
  if (q.approved) return { result: '막힘: 이미 승인한 문항입니다' }

  // 승인 개수에는 상한을 두지 않음. 공고 2.2절 3번은 「응시 시작」만 승인 문항 5~20개로 제한함
  // 21개 이상 승인한 대회는 응시 시작에서 서버(startAttempt)와 DB(T5)가 막음(12/7 바꿈. 전에는 21번째 승인을 막았음)

  const problems = checkApprovable(
    {
      body: q.body,
      choices: q.choices,
      correct: q.correct_choice,
      criterion: q.criterion,
      evidence: q.evidence,
      evidenceSource: q.evidence_source,
    },
    own.contest.sourceText,
  )
  if (problems.length > 0) return { result: `막힘: ${problems.join(' / ')}` }

  const { data: updated, error: upError } = await adminClient()
    .from('qz_questions')
    .update({ approved: true })
    .eq('id', q.id)
    .eq('contest_id', own.contest.id)
    .eq('approved', false)
    .select('id')
  if (upError) {
    // P0001: T4(시작함) 또는 T8(승인 조건)이 거부함. 원문은 보이지 않음
    if (upError.code === 'P0001') return { result: '막힘: DB가 거부했습니다(승인 조건 또는 시작 시각)' }
    return { result: SAVE_FAILED }
  }
  if (!updated || updated.length === 0) return { result: '막힘: 이미 승인한 문항입니다' }
  revalidatePath(`/contests/${own.contest.id}`)
  return { result: '승인했습니다. 이 문항은 대회에서 씁니다' }
}
