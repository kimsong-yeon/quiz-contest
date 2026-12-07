import type { NextConfig } from 'next'

// 모든 응답에 붙이는 보안 머리글(12/7 Task 11 리뷰: 웹 앱이 일반적으로 지켜야 할 보안 수칙)
// - 다른 사이트가 이 앱을 틀(iframe) 안에 넣지 못하게 함(속여서 단추를 누르게 하는 공격을 막음)
// - 브라우저가 파일 종류를 짐작해 바꾸지 못하게 함
// - 다른 사이트로 갈 때 주소의 경로(대회 번호 등)를 보내지 않음
// - 카메라, 마이크, 위치는 쓰지 않음
// 스크립트를 제한하는 CSP(script-src)는 넣지 않음. Next.js가 쓰는 인라인 스크립트가 막혀 화면이 멈출 수 있음
// HTTPS 강제(Strict-Transport-Security)는 Vercel이 이미 붙임
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const nextConfig: NextConfig = {
  // 응답 헤더에 X-Powered-By: Next.js를 붙이지 않음
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
