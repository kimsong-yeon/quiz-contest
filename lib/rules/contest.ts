// 대회 개최 규칙(공고 2.2절 1번·3번, 2.6.10)과 대회 화면에서 보는 사람 구분(설계 6장). 서버와 시험이 함께 씀
// 최종 판정은 DB가 한 번 더 함: 트리거 T2(출제자만, 시작 시각은 지금 이후), 제약 qz_contests_duration, 이름 길이 check
import { isValidDuration, parseKstInput } from './time'
import type { Role } from './profile'

export const CONTEST_TITLE_MAX = 100

export type ContestInput =
  | { ok: true; title: string; startsAt: Date; endsAt: Date }
  | { ok: false; result: string }

// DB의 char_length와 같게 글자(코드 포인트) 수로 셈
function charLength(s: string): number {
  return [...s].length
}

// now는 서버 시각. 화면에서 받은 값만 검사하고, 저장은 부른 쪽이 함
export function parseContestInput(
  title: FormDataEntryValue | null,
  starts: FormDataEntryValue | null,
  ends: FormDataEntryValue | null,
  now: Date,
): ContestInput {
  if (typeof title !== 'string') return { ok: false, result: `막힘: 대회 이름을 1~${CONTEST_TITLE_MAX}자로 적으세요` }
  const name = title.trim()
  const n = charLength(name)
  if (n < 1 || n > CONTEST_TITLE_MAX) {
    return { ok: false, result: `막힘: 대회 이름을 1~${CONTEST_TITLE_MAX}자로 적으세요` }
  }

  const startsAt = typeof starts === 'string' ? parseKstInput(starts) : null
  const endsAt = typeof ends === 'string' ? parseKstInput(ends) : null
  if (!startsAt || !endsAt) {
    return { ok: false, result: '막힘: 시작 시각과 종료 시각을 2026-12-15T09:00 형식(한국 시각)으로 적으세요' }
  }
  if (startsAt.getTime() <= now.getTime()) {
    return { ok: false, result: '막힘: 시작 시각은 지금 이후여야 합니다' }
  }
  if (!isValidDuration(startsAt, endsAt)) {
    return { ok: false, result: '막힘: 대회 길이(시작부터 종료까지)는 6분 이상 24시간 이하여야 합니다' }
  }
  return { ok: true, title: name, startsAt, endsAt }
}

// 대회 화면을 보는 사람(설계 6장 표의 열 이름과 같음)
// - owner: 그 대회를 연 출제자
// - other-setter: 다른 출제자
// - player: 응시자
// - guest: 외부인(로그인하지 않았거나 역할을 정하지 않음)
export type Audience = 'owner' | 'other-setter' | 'player' | 'guest'

export function contestAudience(
  viewer: { userId: string; profile: { role: Role } | null } | null,
  setterId: string,
): Audience {
  if (!viewer || !viewer.profile) return 'guest'
  if (viewer.profile.role === 'player') return 'player'
  return viewer.userId === setterId ? 'owner' : 'other-setter'
}

// 주소의 대회 번호가 uuid 형식인지. 아니면 DB에 묻지 않음(형식 오류가 DB 오류로 번지지 않게 함)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}
