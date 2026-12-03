'use server'

// 역할 선택 서버 액션(공고 2.1절, 설계 3장)
// 역할은 처음 한 번만 정함. 이미 행이 있으면 넣지 않음. DB도 기본 키(user_id)와 트리거 T1로 한 번 더 막음
import { redirect } from 'next/navigation'
import { adminClient } from '../supabase-admin'
import { getViewer, type ActionResult } from '../auth'
import { parseProfileInput } from '../../rules/profile'

const ALREADY = '막힘: 이미 역할을 정했습니다'

export async function createProfile(form: FormData): Promise<ActionResult> {
  const viewer = await getViewer()
  if (!viewer) return { result: '막힘: 로그인이 필요합니다' }
  if (viewer.profile) return { result: ALREADY }

  const input = parseProfileInput(form.get('role'), form.get('display_name'))
  if (!input.ok) return { result: input.result }

  // user_id는 화면에서 받지 않고 로그인 세션(getUser)에서 알아낸 값을 넣음
  const { error } = await adminClient().from('qz_profiles').insert({
    user_id: viewer.userId,
    display_name: input.displayName,
    role: input.role,
  })
  if (error) {
    // 23505: 기본 키 충돌. 다른 탭에서 먼저 정한 경우
    if (error.code === '23505') return { result: ALREADY }
    return { result: '실패: 저장하지 못했습니다. 잠시 뒤 다시 하세요' }
  }
  redirect('/')
}
