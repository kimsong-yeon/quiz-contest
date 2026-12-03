import 'server-only'

// 화면을 만들 때 읽는 함수. 설계 6장 표에 있는 열만 꺼내 돌려줌(표에 없는 열은 보내지 않음)
// qz_ 테이블은 secret 키(adminClient)로만 읽으므로, 누가 무엇을 받는지는 여기서 정함
import { adminClient } from './supabase-admin'
import type { Profile } from './auth'
import { contestAudience, isUuid, type Audience } from '../rules/contest'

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

export type ContestView = {
  contest: ContestSummary
  audience: Audience
  // 시작 시각이 지났는지(화면 표시용). 막는 판정은 서버 액션과 DB의 now()가 함
  started: boolean
  setterData: ContestSetterData | null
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
  if (audience !== 'owner') return { contest, audience, started, setterData: null }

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
  }
}
