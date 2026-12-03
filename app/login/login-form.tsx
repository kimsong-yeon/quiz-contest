'use client'

// S2 로그인 양식. 검사는 서버 액션이 함. 여기서는 결과 글만 보여 줌
import { useActionState } from 'react'
import { loginWithGithub, loginWithPassword } from '../../lib/server/actions/auth'

type State = { result: string }

export default function LoginForm({ initialResult }: { initialResult: string }) {
  const [state, passwordAction, pending] = useActionState(
    async (_prev: State, form: FormData) => loginWithPassword(form),
    { result: initialResult },
  )

  return (
    <>
      <form action={passwordAction}>
        <p>
          <label>
            이메일{' '}
            <input data-testid="login-email" name="email" type="email" autoComplete="username" required maxLength={254} />
          </label>
        </p>
        <p>
          <label>
            비밀번호{' '}
            <input data-testid="login-password" name="password" type="password" autoComplete="current-password" required maxLength={72} />
          </label>
        </p>
        <button data-testid="login-submit" type="submit" disabled={pending}>
          로그인
        </button>
      </form>

      <form action={loginWithGithub}>
        <button data-testid="login-github" type="submit">
          깃허브로 로그인
        </button>
      </form>

      {state.result !== '' && <p data-testid="result">{state.result}</p>}
    </>
  )
}
