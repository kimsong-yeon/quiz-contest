import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { sessionClient } from './supabase-session'
import { adminClient } from './supabase-admin'
import { defaultDisplayName, type Role } from '../rules/profile'

export type Profile = { user_id: string; display_name: string; role: Role }

export type ActionResult = { result: string }

// 지금 로그인한 사용자. getUser()는 Supabase Auth 서버에 토큰을 물어봄
// getSession()은 쿠키를 그대로 믿으므로 쓰지 않음(설계 3장). 한 요청 안에서는 한 번만 물어봄(cache)
const currentUser = cache(async (): Promise<User | null> => {
  const supabase = await sessionClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return data.user
})

// 로그인하지 않았으면 null. 로그인했지만 역할을 정하지 않았으면 profile이 null
// 역할은 qz_profiles.role에서만 읽음(user_metadata는 사용자가 바꿀 수 있으므로 쓰지 않음)
export const getViewer = cache(
  async (): Promise<{ userId: string; profile: Profile | null } | null> => {
    const user = await currentUser()
    if (!user) return null
    const { data, error } = await adminClient()
      .from('qz_profiles')
      .select('user_id, display_name, role')
      .eq('user_id', user.id)
      .maybeSingle()
    // DB 오류 원문은 화면에 보이지 않음(설계 10장)
    if (error) throw new Error('프로필을 읽지 못함')
    return { userId: user.id, profile: (data as Profile | null) ?? null }
  },
)

// 로그인과 역할이 모두 있어야 하는 화면과 액션에서 씀
export async function requireProfile(): Promise<{ userId: string; profile: Profile }> {
  const viewer = await getViewer()
  if (!viewer) redirect('/login')
  if (!viewer.profile) redirect('/onboarding')
  return { userId: viewer.userId, profile: viewer.profile }
}

// 역할 선택 화면의 표시 이름 기본값(깃허브 아이디). 기본값으로만 씀
export async function suggestedDisplayName(): Promise<string> {
  const user = await currentUser()
  return defaultDisplayName(user?.user_metadata)
}
