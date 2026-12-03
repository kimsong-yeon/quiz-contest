'use client'

// S4 대회 개최 양식. 검사와 저장은 서버 액션(createContest)이 함
// 브라우저 쪽 검사(min, required 등)는 두지 않음. 잘못된 값도 서버로 보내 result에 「막힘」을 보임
import { useActionState } from 'react'
import { createContest } from '../../../lib/server/actions/contest'

type State = { result: string; title: string; starts: string; ends: string }

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '')

export default function ContestForm() {
  const [state, action, pending] = useActionState(
    async (_prev: State, form: FormData): Promise<State> => {
      const r = await createContest(form)
      // 막혔을 때 적은 값을 칸에 그대로 남김(React가 양식을 비우므로 기본값으로 다시 넣음)
      return { result: r.result, title: text(form.get('title')), starts: text(form.get('starts_at')), ends: text(form.get('ends_at')) }
    },
    { result: '', title: '', starts: '', ends: '' },
  )

  return (
    <form action={action}>
      <p>
        <label>
          대회 이름(1~100자){' '}
          <input data-testid="contest-title" name="title" defaultValue={state.title} />
        </label>
      </p>
      <p>
        <label>
          시작 시각(한국 시각){' '}
          <input data-testid="contest-starts" name="starts_at" type="datetime-local" defaultValue={state.starts} />
        </label>
      </p>
      <p>
        <label>
          종료 시각(한국 시각){' '}
          <input data-testid="contest-ends" name="ends_at" type="datetime-local" defaultValue={state.ends} />
        </label>
      </p>
      <button data-testid="contest-save" type="submit" disabled={pending}>
        저장
      </button>
      {state.result !== '' && <p data-testid="result">{state.result}</p>}
    </form>
  )
}
