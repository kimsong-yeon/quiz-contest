import 'server-only'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AUTH_COOKIE_OPTIONS } from './auth-cookie'

// 로그인 세션 클라이언트(설계 9장). publishable 키와 요청의 쿠키로 "누가 로그인했는지"만 알아냄
// qz_ 테이블은 이 클라이언트로 읽지 않음(anon/authenticated 권한을 거둬 42501이 남). 테이블은 adminClient로 읽음
export async function sessionClient(): Promise<SupabaseClient> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Supabase 환경 변수가 없음')

  const cookieStore = await cookies()
  return createServerClient(url, key, {
    // 로그인 쿠키를 스크립트가 읽지 못하게 함(HttpOnly). setAll에서도 한 번 더 덮어씀
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, { ...options, ...AUTH_COOKIE_OPTIONS })
          }
        } catch {
          // 화면(서버 컴포넌트)을 그리는 중에는 쿠키를 쓸 수 없음
          // 세션 갱신은 proxy.ts가 맡으므로 여기서는 무시함
        }
      },
    },
  })
}
