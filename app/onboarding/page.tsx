// S3 역할 선택(공고 2.1절, 설계 3장). 로그인하지 않았으면 /login으로 보냄
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getViewer, suggestedDisplayName } from '../../lib/server/auth'
import { ROLE_LABEL } from '../../lib/rules/profile'
import ProfileForm from './profile-form'

export default async function OnboardingPage() {
  const viewer = await getViewer()
  if (!viewer) redirect('/login')

  if (viewer.profile) {
    // 이미 정했으면 양식을 보이지 않음. 양식을 거치지 않고 액션을 불러도 서버가 막음(createProfile)
    return (
      <>
        <h1>역할 선택</h1>
        <p data-testid="result">막힘: 이미 역할을 정했습니다</p>
        <p>지금 역할은 {ROLE_LABEL[viewer.profile.role]}이고, 바꿀 수 없습니다.</p>
        <p>
          <Link href="/">첫 화면</Link>
        </p>
      </>
    )
  }

  return (
    <>
      <h1>역할 선택</h1>
      <p>역할은 한 번 정하면 바꿀 수 없습니다.</p>
      <ProfileForm defaultName={await suggestedDisplayName()} />
    </>
  )
}
