import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { AUTH_COOKIE_OPTIONS } from './lib/server/auth-cookie'

// 세션 갱신(Next.js 16에서는 middleware 대신 proxy라는 이름을 씀)
// 화면(서버 컴포넌트)은 쿠키를 쓸 수 없으므로, 로그인 토큰이 만료되면 여기서 새로 받아 쿠키에 씀
// 권한 판단은 여기서 하지 않음. 화면과 서버 액션이 getViewer()(getUser)로 다시 검사함
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return response

  const supabase = createServerClient(url, key, {
    // 로그인 쿠키를 스크립트가 읽지 못하게 함(HttpOnly). setAll에서도 한 번 더 덮어씀
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, cacheHeaders) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, { ...options, ...AUTH_COOKIE_OPTIONS })
        }
        // 새 토큰이 담긴 응답이 중간 캐시에 남지 않게 함
        for (const [k, v] of Object.entries(cacheHeaders ?? {})) response.headers.set(k, v)
      },
    },
  })

  // 토큰을 확인하고, 만료됐으면 새로 받음(setAll이 불림)
  await supabase.auth.getClaims()
  return response
}

export const config = {
  // 정적 파일과 이미지에는 돌리지 않음
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
