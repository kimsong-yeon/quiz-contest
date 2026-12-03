'use client'

// S3 역할 선택 양식. 검사와 저장은 서버 액션(createProfile)이 함
import { useActionState } from 'react'
import { createProfile } from '../../lib/server/actions/profile'

type State = { result: string }

export default function ProfileForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(
    async (_prev: State, form: FormData) => createProfile(form),
    { result: '' },
  )

  return (
    <form action={action}>
      <fieldset>
        <legend>역할</legend>
        <p>
          <label>
            <input type="radio" name="role" value="setter" required /> 출제자: 대회를 열고 문항을 냄. 응시할 수 없음
          </label>
        </p>
        <p>
          <label>
            <input type="radio" name="role" value="player" /> 응시자: 대회에 응시함. 대회를 열 수 없음
          </label>
        </p>
      </fieldset>
      <p>
        <label>
          표시 이름(1~20자, 순위표에 보임){' '}
          <input name="display_name" defaultValue={defaultName} required maxLength={20} />
        </label>
      </p>
      <button type="submit" disabled={pending}>
        정하기
      </button>
      {state.result !== '' && <p data-testid="result">{state.result}</p>}
    </form>
  )
}
