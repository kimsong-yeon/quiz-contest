'use client'

// S5 대회 화면의 응시자 칸(공고 2.2절 3~4번, 2.6.6, 설계 7.4항, 8장). 응시자에게만 보임(page.tsx가 가림)
// - 새 응시: start-attempt. 누르면 서버 액션이 검사(진행 중, 승인 문항 5~20개, 한 번만)하고 응시 화면으로 보냄
//   시작 전이나 종료 뒤에도 단추는 보이며, 누르면 서버가 「막힘」을 돌려줌(공고 2.4절)
// - 진행 중인 응시: 「이어 풀기」. 이 단추에는 data-testid를 붙이지 않음(2.6.6, 2.6.11 점검 코드의 ② 줄)
// - 제출한 응시: 시작 단추 없음
import Link from 'next/link'
import { useActionState } from 'react'
import { startAttempt } from '../../../lib/server/actions/attempt'
import type { PlayerAttemptState } from '../../../lib/server/queries'

export default function PlayerPanel({ contestId, attempt }: { contestId: string; attempt: PlayerAttemptState }) {
  const [result, action, pending] = useActionState(async (_prev: string, form: FormData): Promise<string> => {
    // contestId는 숨은 입력에서 읽음. 바꿔서 보내도 서버가 그 대회를 DB에서 다시 확인함
    const r = await startAttempt(String(form.get('contestId') ?? ''))
    return r.result
  }, '')

  return (
    <section>
      <h2>응시</h2>
      <ul>
        <li>시작 시각부터 종료 시각 전까지 응시를 시작할 수 있습니다.</li>
        <li>제한 시간은 응시를 시작한 때부터 5분입니다. 5분이 지난 뒤에 제출하면 지각(0점)입니다.</li>
        <li>한 대회에 한 번만 응시할 수 있고, 제출한 답안은 고칠 수 없습니다.</li>
      </ul>

      {attempt === 'none' && (
        <form action={action}>
          <input type="hidden" name="contestId" value={contestId} />
          <button data-testid="start-attempt" type="submit" disabled={pending}>
            응시 시작
          </button>
        </form>
      )}
      {attempt === 'open' && (
        <p>
          응시 중입니다. <Link href={`/contests/${contestId}/attempt`}>이어 풀기</Link>
        </p>
      )}
      {attempt === 'submitted' && <p>이 대회에 응시하고 답안을 제출했습니다.</p>}

      {result !== '' && <p data-testid="result">{result}</p>}
    </section>
  )
}
