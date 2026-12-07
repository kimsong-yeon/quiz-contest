// S9 응시 목록(공고 2.2절 8번, 2.6.1, 설계 6장, 8장)
// - 로그인하지 않았으면 /login, 역할을 정하지 않았으면 /onboarding으로 보냄(requireProfile)
// - 그 대회를 연 출제자에게만 보임. 다른 출제자와 응시자에게는 데이터 없이 「막힘」(getAttemptsForSetter가 가림)
// - 응시마다 이름, 상태, 시작 시각, 화면을 벗어난 횟수(leave-count). 점수와 답안은 보이지 않음
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireProfile } from '../../../../lib/server/auth'
import { getAttemptsForSetter } from '../../../../lib/server/queries'
import { formatKst } from '../../../../lib/rules/time'

export default async function AttemptsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await requireProfile()
  const view = await getAttemptsForSetter(id, viewer)
  if (!view) notFound()

  const { contest } = view
  return (
    <>
      <h1>{contest.title}: 응시 목록</h1>

      {view.kind === 'blocked' ? (
        <p data-testid="result">{view.result}</p>
      ) : view.rows.length === 0 ? (
        <p>아직 응시가 없습니다.</p>
      ) : (
        <>
          <p>화면을 벗어난 횟수는 점수에 영향을 주지 않습니다. 횟수가 많은 응시자에게는 앱 밖에서 따로 상황을 확인할 수 있습니다.</p>
          <table>
            <thead>
              <tr>
                <th>이름</th>
                <th>상태</th>
                <th>시작 시각(한국 시각)</th>
                <th>화면을 벗어난 횟수</th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.name}</td>
                  <td>{r.status}</td>
                  <td>{formatKst(new Date(r.startedAt))}</td>
                  <td data-testid="leave-count">{r.leaveCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <p>
        <Link href={`/contests/${contest.id}`}>대회 화면</Link>
      </p>
    </>
  )
}
