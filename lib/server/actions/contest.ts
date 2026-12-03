'use server'

// 대회 개최 서버 액션(공고 2.2절 1번·3번, 2.6.10, 설계 7.1항)
// 서버 액션은 누구나 직접 부를 수 있는 공개 주소이므로, 처음에 로그인과 역할을 다시 검사함(설계 6장)
// DB도 한 번 더 막음: 트리거 T2(출제자만, 시작 시각은 지금 이후), 제약 qz_contests_duration, 이름 길이 check
import { redirect } from 'next/navigation'
import { adminClient } from '../supabase-admin'
import { getViewer, type ActionResult } from '../auth'
import { parseContestInput } from '../../rules/contest'

export async function createContest(form: FormData): Promise<ActionResult> {
  const viewer = await getViewer()
  if (!viewer) return { result: '막힘: 로그인이 필요합니다' }
  if (!viewer.profile) return { result: '막힘: 역할을 먼저 정하세요' }
  if (viewer.profile.role !== 'setter') return { result: '막힘: 출제자만 대회를 열 수 있습니다' }

  // 시각 칸 값은 오프셋이 없으면 한국 시각으로 읽음. Vercel 서버가 UTC여도 결과가 같음
  const input = parseContestInput(form.get('title'), form.get('starts_at'), form.get('ends_at'), new Date())
  if (!input.ok) return { result: input.result }

  // setter_id는 화면에서 받지 않고 로그인 세션(getUser)에서 알아낸 값을 넣음
  const { data, error } = await adminClient()
    .from('qz_contests')
    .insert({
      setter_id: viewer.userId,
      title: input.title,
      starts_at: input.startsAt.toISOString(),
      ends_at: input.endsAt.toISOString(),
    })
    .select('id')
    .single()

  if (error) {
    // P0001: 트리거 T2가 거부함. 23514: check 제약(길이, 이름)이 거부함
    // 서버 검사를 지난 뒤 DB 시각으로 다시 판정해 거부된 경우임(예: 저장하는 사이 시작 시각이 지남)
    if (error.code === 'P0001' || error.code === '23514') {
      return { result: '막힘: DB가 거부했습니다. 시작 시각은 지금 이후, 길이는 6분 이상 24시간 이하로 정하세요' }
    }
    return { result: '실패: 저장하지 못했습니다. 잠시 뒤 다시 하세요' }
  }
  redirect(`/contests/${(data as { id: string }).id}`)
}
