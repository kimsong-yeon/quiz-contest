// S1 첫 화면. 대회 목록은 Task 6에서 DB와 연결함
// 로그인했지만 역할을 정하지 않았으면 /onboarding으로 보냄(설계 3장)
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '../lib/server/auth'
import { logout } from '../lib/server/actions/auth'
import { ROLE_LABEL } from '../lib/rules/profile'

export default async function HomePage() {
  const viewer = await getViewer()
  if (viewer && !viewer.profile) redirect('/onboarding')
  const profile = viewer?.profile ?? null

  return (
    <>
      <h1>퀴즈 대회</h1>
      <nav>
        {profile ? (
          <>
            <p>
              {profile.display_name}({ROLE_LABEL[profile.role]})
            </p>
            {profile.role === 'setter' && (
              <p>
                <Link data-testid="contest-new" href="/contests/new">
                  대회 열기
                </Link>
              </p>
            )}
            <form action={logout}>
              <button data-testid="logout" type="submit">
                로그아웃
              </button>
            </form>
          </>
        ) : (
          <p>
            <Link href="/login">로그인</Link>
          </p>
        )}
      </nav>
      <section>
        <h2>대회 목록</h2>
        <p>아직 대회가 없습니다.</p>
      </section>
    </>
  )
}
