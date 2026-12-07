// S7 내 답안(공고 2.3절 2~3번, 2.6.7, 설계 7.5항, 8장)
// - 로그인하지 않았으면 /login, 역할을 정하지 않았으면 /onboarding으로 보냄(requireProfile)
// - 자기 응시를 제출한 응시자에게만 보임. 그 밖에는 데이터 없이 「막힘」(getMyAnswers가 가림)
// - 정답 공개 시각 전: 행마다 본문과 my-choice만 둠. 정답이나 맞고 틀림에 관한 글을 행 안에 두지 않음
// - 정답 공개 시각 뒤: correct-choice와 맞고 틀림을 더함. 정답 번호는 이때에만 서버가 DB에서 읽음
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireProfile } from '../../../../lib/server/auth'
import { getMyAnswers } from '../../../../lib/server/queries'
import { formatKst } from '../../../../lib/rules/time'
import { MY_CHOICE_LABEL, NO_CHOICE } from '../../../../lib/rules/results'

export default async function MyAnswersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await requireProfile()
  const view = await getMyAnswers(id, viewer)
  if (!view) notFound()

  const { contest } = view
  return (
    <>
      <h1>{contest.title}: 내 답안</h1>

      {view.kind === 'blocked' ? (
        <p data-testid="result">{view.result}</p>
      ) : (
        <>
          {view.revealed ? (
            <p>정답 공개 시각({formatKst(new Date(view.revealAt))})이 지나 정답을 함께 보입니다.</p>
          ) : (
            <p>
              문항별 결과는 {formatKst(new Date(view.revealAt))}(한국 시각, 대회 종료 5분 뒤)부터 이 화면에서 볼 수 있습니다.
            </p>
          )}
          <section data-testid="my-answers">
            <p>
              내 점수: <span data-testid="my-score">{view.score}</span>점(문항 {view.rows.length}개)
              {view.isLate ? '. 지각 제출이라 0점입니다' : ''}
            </p>
            <ol>
              {view.rows.map((r) => (
                <li key={r.questionId} data-testid="my-answer-row">
                  <p>{r.body}</p>
                  <p>
                    {MY_CHOICE_LABEL}: <span data-testid="my-choice">{r.myChoice ?? NO_CHOICE}</span>
                  </p>
                  {view.revealed && r.correctChoice !== null && (
                    <p>
                      정답: <span data-testid="correct-choice">{r.correctChoice}</span>
                      {r.correct === null ? '' : r.correct ? ' (맞음)' : ' (틀림)'}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <p>
        <Link href={`/contests/${contest.id}`}>대회 화면</Link> · <Link href={`/contests/${contest.id}/leaderboard`}>순위표</Link>
      </p>
    </>
  )
}
