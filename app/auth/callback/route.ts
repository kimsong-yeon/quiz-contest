// 깃허브 로그인 복귀(설계 3장). Supabase가 ?code=…를 붙여 이리로 보냄
// 코드를 세션(쿠키)으로 바꾸고 첫 화면으로 보냄. 역할이 없으면 첫 화면이 /onboarding으로 보냄
import { NextResponse, type NextRequest } from 'next/server'
import { sessionClient } from '../../../lib/server/supabase-session'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  if (code) {
    const supabase = await sessionClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL('/', request.url))
  }
  // 코드가 없거나(깃허브에서 취소, OAuth state 만료) 바꾸지 못하면 로그인 화면에 「실패」를 보임
  return NextResponse.redirect(new URL('/login?error=github', request.url))
}
