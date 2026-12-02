import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { shortSha } from '../lib/rules/build'

export const metadata: Metadata = {
  title: '퀴즈 대회',
  description: '공정한 온라인 퀴즈 대회',
}

// 공고 2.6.9: 모든 화면 아래에 커밋 번호와 제출자를 둠(로그인하지 않은 첫 화면 포함)
const BUILD_SHA = shortSha(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA)
const SUBMITTER = '1928 김송연'

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <main>{children}</main>
        <footer>
          <span data-testid="build-sha">{BUILD_SHA}</span>{' '}
          <span data-testid="submitter">{SUBMITTER}</span>
        </footer>
      </body>
    </html>
  )
}
