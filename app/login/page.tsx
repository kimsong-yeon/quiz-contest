// S2 로그인(공고 2.6.2). 이미 로그인했으면 첫 화면으로 보냄
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer } from '../../lib/server/auth'
import LoginForm from './login-form'

type Props = { searchParams: Promise<{ error?: string | string[] }> }

export default async function LoginPage({ searchParams }: Props) {
  if (await getViewer()) redirect('/')

  // /auth/callback이나 깃허브 로그인 액션이 실패하면 ?error=github로 돌아옴. 오류 원문은 보이지 않음
  const { error } = await searchParams
  const initialResult = error === 'github' ? '실패: 깃허브 로그인을 마치지 못했습니다. 다시 눌러 주세요' : ''

  return (
    <>
      <h1>로그인</h1>
      <LoginForm initialResult={initialResult} />
      <p>
        <Link href="/">첫 화면</Link>
      </p>
    </>
  )
}
