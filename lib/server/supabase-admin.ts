import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// secret 키 클라이언트(설계 1.2항, 9장). RLS를 건너뛰므로 서버 코드에서만 씀
// 이 클라이언트로 DB에 가면 auth.uid()가 비어 있음. 그래서 사용자 번호는 늘 getViewer()가 알아낸 값을 넣고,
// 화면에서 넘어온 값은 쓰지 않음
let client: SupabaseClient | null = null

export function adminClient(): SupabaseClient {
  if (client) return client
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Supabase 환경 변수가 없음')
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return client
}
