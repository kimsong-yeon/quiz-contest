// S4 대회 개최(공고 2.6.3, 설계 8장). 로그인하지 않았으면 /login, 역할이 없으면 /onboarding으로 보냄
// 응시자에게는 양식 없이 「막힘」을 보임. 양식을 거치지 않고 액션을 불러도 서버가 막음(createContest)
import Link from 'next/link'
import { requireProfile } from '../../../lib/server/auth'
import ContestForm from './contest-form'

export default async function NewContestPage() {
  const { profile } = await requireProfile()

  if (profile.role !== 'setter') {
    return (
      <>
        <h1>대회 열기</h1>
        <p data-testid="result">막힘: 출제자만 대회를 열 수 있습니다</p>
        <p>
          <Link href="/">첫 화면</Link>
        </p>
      </>
    )
  }

  return (
    <>
      <h1>대회 열기</h1>
      <ul>
        <li>시각은 한국 시각으로 적습니다.</li>
        <li>시작 시각은 지금 이후여야 합니다.</li>
        <li>대회 길이(시작부터 종료까지)는 6분 이상 24시간 이하입니다.</li>
        <li>시작 시각이 지나면 대회 이름, 시각, 문항을 고칠 수 없습니다.</li>
      </ul>
      <ContestForm />
      <p>
        <Link href="/">첫 화면</Link>
      </p>
    </>
  )
}
