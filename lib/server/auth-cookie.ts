// 로그인 쿠키(sb-...-auth-token) 설정. proxy.ts와 supabase-session.ts가 함께 씀(12/7 Task 11 리뷰)
// - @supabase/ssr의 기본값은 httpOnly: false라, 화면에서 도는 스크립트가 document.cookie로 로그인 토큰을 읽을 수 있었음
// - 이 앱의 브라우저 코드는 Supabase를 직접 부르지 않음(createBrowserClient 없음, 접근 방식 C). 쿠키는 서버만 읽으면 됨
// - secure: 배포(https)에서는 https로만 보냄. 로컬 개발(http://localhost, npm run dev)에서는 끔
// - sameSite, path는 라이브러리 기본값과 같음
export const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
}
