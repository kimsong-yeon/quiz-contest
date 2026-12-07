// S8 순위표(공고 2.3절 4번, 2.6.8, 설계 7.6항, 8장). 외부인도 봄(로그인하지 않아도 됨)
// - 제한 시간 안에 제출한 응시만 보임. 지각 제출과 미제출은 뺌(getLeaderboard가 DB에서 읽을 때 뺌)
// - 행마다 순위, 이름(display_name), 점수, 걸린 시간(초)만 보임. 이메일은 보내지 않음
// - rank, score, elapsed 칸에는 숫자만 씀. 단위(점, 초)는 표 머리에 적음
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { getLeaderboard } from '../../../../lib/server/queries'
import { formatKst } from '../../../../lib/rules/time'

export default async function LeaderboardPage({ params }: { params: Promise<{ id: string }> }) {
  // 요청마다 새로 만듦(순위표가 늦게 바뀌지 않게 함, 설계 6장)
  await connection()
  const { id } = await params
  const board = await getLeaderboard(id)
  if (!board) notFound()

  const { contest, rows } = board
  return (
    <>
      <h1>{contest.title}: 순위표</h1>
      <p>
        대회 {formatKst(new Date(contest.starts_at))} ~ {formatKst(new Date(contest.ends_at))}(한국 시각). 제한 시간 안에
        제출한 응시만 보입니다. 점수가 높은 순, 같으면 걸린 시간이 짧은 순입니다.
      </p>

      {rows.length === 0 ? (
        <p>아직 순위표에 오른 응시가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              <th>점수(점)</th>
              <th>걸린 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-testid="leaderboard-row">
                <td data-testid="rank">{r.rank}</td>
                <td data-testid="name">{r.name}</td>
                <td data-testid="score">{r.score}</td>
                <td data-testid="elapsed">{r.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p>
        <Link href={`/contests/${contest.id}`}>대회 화면</Link> · <Link href="/">첫 화면</Link>
      </p>
    </>
  )
}
