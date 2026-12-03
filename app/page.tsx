// S1 첫 화면. 대회 목록은 외부인에게도 보임(공고 2.6.1). 대회마다 contest-link
// 로그인했지만 역할을 정하지 않았으면 /onboarding으로 보냄(설계 3장)
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '../lib/server/auth'
import { logout } from '../lib/server/actions/auth'
import { listContests } from '../lib/server/queries'
import { ROLE_LABEL } from '../lib/rules/profile'
import { formatKst } from '../lib/rules/time'

export default async function HomePage() {
  const viewer = await getViewer()
  if (viewer && !viewer.profile) redirect('/onboarding')
  const profile = viewer?.profile ?? null
  const contests = await listContests()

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
        {contests.length === 0 ? (
          <p>아직 대회가 없습니다.</p>
        ) : (
          <ul>
            {contests.map((c) => (
              <li key={c.id}>
                <Link data-testid="contest-link" href={`/contests/${c.id}`}>
                  {c.title}
                </Link>{' '}
                ({formatKst(new Date(c.starts_at))} ~ {formatKst(new Date(c.ends_at))}, 한국 시각)
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
