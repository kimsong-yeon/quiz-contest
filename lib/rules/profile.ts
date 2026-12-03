// 역할 선택 양식(S3 /onboarding) 검사(공고 2.1절, 설계 3장)
// DB 제약(qz_profiles)과 같은 기준: role은 setter/player, display_name은 앞뒤 빈칸을 뗀 뒤 1~20자

export type Role = 'setter' | 'player'

export const ROLE_LABEL: Record<Role, string> = { setter: '출제자', player: '응시자' }

export const DISPLAY_NAME_MAX = 20

export type ProfileInput =
  | { ok: true; role: Role; displayName: string }
  | { ok: false; result: string }

// DB의 char_length처럼 글자(코드 포인트) 수로 셈. JS의 length는 이모지를 2로 셈
function charLength(s: string): number {
  return [...s].length
}

export function parseProfileInput(
  role: FormDataEntryValue | null,
  displayName: FormDataEntryValue | null,
): ProfileInput {
  if (role !== 'setter' && role !== 'player') {
    return { ok: false, result: '실패: 역할(출제자 또는 응시자)을 고르세요' }
  }
  if (typeof displayName !== 'string') {
    return { ok: false, result: '실패: 표시 이름을 적으세요' }
  }
  const name = displayName.trim()
  const n = charLength(name)
  if (n < 1 || n > DISPLAY_NAME_MAX) {
    return { ok: false, result: `실패: 표시 이름은 1~${DISPLAY_NAME_MAX}자로 적으세요` }
  }
  return { ok: true, role, displayName: name }
}

// 깃허브로 로그인한 사용자의 표시 이름 기본값(깃허브 아이디). 기본값으로만 쓰고 권한 판단에는 쓰지 않음
export function defaultDisplayName(metadata: Record<string, unknown> | undefined): string {
  const v = metadata?.user_name ?? metadata?.preferred_username
  if (typeof v !== 'string') return ''
  return [...v.trim()].slice(0, DISPLAY_NAME_MAX).join('')
}
