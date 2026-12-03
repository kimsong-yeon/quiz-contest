'use server'

// 로그인·로그아웃 서버 액션(설계 3장). 서버 액션은 누구나 직접 부를 수 있으므로 처음에 getViewer()로 검사함(설계 6장)
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { sessionClient } from '../supabase-session'
import { getViewer, type ActionResult } from '../auth'

const EMAIL_MAX = 254
const PASSWORD_MAX = 72

// 이메일·비밀번호 로그인. 성공하면 첫 화면으로 보냄(역할이 없으면 첫 화면이 /onboarding으로 보냄)
export async function loginWithPassword(form: FormData): Promise<ActionResult> {
  if (await getViewer()) redirect('/')

  const email = form.get('email')
  const password = form.get('password')
  if (
    typeof email !== 'string' || typeof password !== 'string' ||
    email.trim() === '' || password === '' ||
    email.length > EMAIL_MAX || password.length > PASSWORD_MAX
  ) {
    return { result: '실패: 이메일과 비밀번호를 적으세요' }
  }

  const supabase = await sessionClient()
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  // 어느 쪽이 틀렸는지, 오류 원문은 알려 주지 않음(설계 10장)
  if (error) return { result: '실패: 이메일 또는 비밀번호가 맞지 않습니다' }
  redirect('/')
}

// 이 요청이 들어온 주소(예: https://quiz-contest-coral.vercel.app). 깃허브 인증 뒤 돌아올 곳을 만듦
// 이 주소로 만든 돌아올 곳이 Supabase의 Redirect URLs에 없으면 Supabase가 받아 주지 않음
async function requestOrigin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

// 깃허브 로그인. Supabase에서 깃허브 인증 주소를 받아 그리로 보냄
export async function loginWithGithub(): Promise<void> {
  if (await getViewer()) redirect('/')

  const supabase = await sessionClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: { redirectTo: `${await requestOrigin()}/auth/callback` },
  })
  if (error || !data.url) redirect('/login?error=github')
  redirect(data.url)
}

// 로그아웃. 이 브라우저의 세션만 끝냄(scope local). 다른 기기의 로그인은 그대로 둠
export async function logout(): Promise<void> {
  if (await getViewer()) {
    const supabase = await sessionClient()
    await supabase.auth.signOut({ scope: 'local' })
  }
  redirect('/')
}
