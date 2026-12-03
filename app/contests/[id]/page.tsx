// S5 대회 화면(공고 2.2절 3번, 2.6.1, 설계 6장·8장). 외부인도 볼 수 있음
// 모두에게: 대회 이름, 시작·종료 시각(한국 시각)
// 그 대회의 출제자에게만: 자료와 자료 출처. 문항 넣기와 승인은 Task 7에서 붙임
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getViewer } from '../../../lib/server/auth'
import { getContestView } from '../../../lib/server/queries'
import { formatKst } from '../../../lib/rules/time'

export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await getViewer()
  const view = await getContestView(id, viewer)
  if (!view) notFound()

  const { contest, audience, setterData } = view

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
        <section>
          <h2>자료(출제자만 봄)</h2>
          {setterData.source_text === '' ? (
            <p>아직 자료가 없습니다.</p>
          ) : (
            <pre style={{ whiteSpace: 'pre-wrap' }}>{setterData.source_text}</pre>
          )}
          {setterData.source_origin !== '' && <p>출처: {setterData.source_origin}</p>}
        </section>
      )}

      <p>
        <Link href="/">첫 화면</Link>
      </p>
    </>
  )
}
