// S5 대회 화면(공고 2.2절 3번, 2.6.1, 설계 6장·8장). 외부인도 볼 수 있음
// 모두에게: 대회 이름, 시작·종료 시각(한국 시각)
// 그 대회의 출제자에게만: 자료, 자료 출처, 문항(정답, 근거 포함), 문항 넣기와 승인(SetterPanel)
//   다른 출제자, 응시자, 외부인에게는 getContestView가 이 데이터를 아예 돌려주지 않음
// 응시자에게만: 자기 응시 상태에 따라 응시 시작(start-attempt) 또는 이어 풀기(PlayerPanel)
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getViewer } from '../../../lib/server/auth'
import { getContestView } from '../../../lib/server/queries'
import { formatKst } from '../../../lib/rules/time'
import SetterPanel from './SetterPanel'
import PlayerPanel from './PlayerPanel'

// 이 화면에서 부르는 서버 액션(ai-draft)은 오픈라우터를 20초까지 기다림. Vercel 함수 실행 시간을 30초로 둠
export const maxDuration = 30

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await getViewer()
  const view = await getContestView(id, viewer)
  if (!view) notFound()

  const { contest, audience, started, setterData, playerAttempt } = view

  return (
    <>
      <h1>{contest.title}</h1>
      <dl>
        <dt>시작 시각</dt>
        <dd>{formatKst(new Date(contest.starts_at))}</dd>
        <dt>종료 시각</dt>
        <dd>{formatKst(new Date(contest.ends_at))}</dd>
      </dl>
      <p>시각은 모두 한국 시각입니다.</p>

      {audience === 'owner' && setterData && (
        <SetterPanel
          contestId={contest.id}
          sourceText={setterData.source_text}
          sourceOrigin={setterData.source_origin}
          questions={setterData.questions}
          started={started}
        />
      )}

      {audience === 'player' && playerAttempt && <PlayerPanel contestId={contest.id} attempt={playerAttempt} />}

      <p>
        <Link href="/">첫 화면</Link>
      </p>
    </>
  )
}
