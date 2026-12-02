// 화면 아래 build-sha 표지에 보일 커밋 번호(공고 2.6.9)
// Vercel이 넣는 NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA의 앞 7자리. 값이 없으면(로컬) 'local'
export function shortSha(sha: string | undefined): string {
  const value = (sha ?? '').trim()
  return value === '' ? 'local' : value.slice(0, 7)
}
