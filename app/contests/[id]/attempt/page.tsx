// S6 응시 화면(공고 2.2절 4~5번·7~8번, 2.6.6, 설계 7.4항, 8장)
// - 로그인하지 않았으면 /login, 역할을 정하지 않았으면 /onboarding으로 보냄(requireProfile)
// - 자기 응시가 있는 응시자에게만 문항을 보냄. 그 밖에는 문항 없이 「막힘」(getAttemptView가 가림)
// - 미제출이면 제한 시간이나 종료 시각이 지났어도 문항과 선택지를 보이고 고르고 낼 수 있게 함(12/4 보완 2.2절 5번)
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireProfile } from '../../../../lib/server/auth'
import { getAttemptView } from '../../../../lib/server/queries'
import { formatKst } from '../../../../lib/rules/time'
import AttemptClient from './AttemptClient'

export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await requireProfile()
  const view = await getAttemptView(id, viewer)
  if (!view) notFound()

  const { contest } = view
  return (
    <>
      <h1>{contest.title}: 응시</h1>
      <p>
        대회 {formatKst(new Date(contest.starts_at))} ~ {formatKst(new Date(contest.ends_at))}(한국 시각). 제한 시간은 응시를
        시작한 때부터 5분입니다.
      </p>

      {view.kind === 'open' ? (
        <AttemptClient
          contestId={contest.id}
          questions={view.questions}
          startedAt={Date.parse(view.startedAt)}
          serverNow={Date.now()}
          leaveCount={view.leaveCount}
        />
      ) : (
        <>
          <p data-testid="result">{view.result}</p>
          {view.kind === 'submitted' && (
            <p>
              <Link data-testid="my-answers-link" href={`/contests/${contest.id}/my`}>
                내 답안
              </Link>
            </p>
          )}
        </>
      )}

      <p>
        <Link href={`/contests/${contest.id}`}>대회 화면</Link>
      </p>
    </>
  )
}
