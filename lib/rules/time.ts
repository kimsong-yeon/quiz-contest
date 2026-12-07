// 시각 규칙(공고 2.2절 3번·5번, 2.3절 1번, 2.6.10). 서버와 시험이 함께 씀
// 최종 판정은 DB의 now()가 함(설계 7.1항). 이 함수들은 서버가 먼저 검사하고 안내 문구를 보일 때 씀

export const LIMIT_MS = 5 * 60 * 1000 // 응시 제한 시간 5분
export const MIN_DURATION_MS = 6 * 60 * 1000 // 대회 길이 하한 6분
export const MAX_DURATION_MS = 24 * 60 * 60 * 1000 // 대회 길이 상한 24시간
const KST_OFFSET_MS = 9 * 60 * 60 * 1000

const INPUT_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/

// 시각 칸의 값을 해석함. 오프셋이 없으면 한국 시각(+09:00)으로 봄. 형식이 틀리거나 없는 날짜면 null
export function parseKstInput(value: string): Date | null {
  const m = INPUT_RE.exec(value.trim())
  if (!m) return null
  const [, y, mo, d, h, mi, s = '0', ms = '0', offset] = m
  const year = Number(y)
  const month = Number(mo)
  const day = Number(d)
  const hour = Number(h)
  const minute = Number(mi)
  const second = Number(s)
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return null

  const asUtc = Date.UTC(year, month - 1, day, hour, minute, second, Number(ms.padEnd(3, '0')))
  const check = new Date(asUtc)
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null // 2월 30일처럼 없는 날짜
  }

  let offsetMs = KST_OFFSET_MS
  if (offset === 'Z') {
    offsetMs = 0
  } else if (offset) {
    const sign = offset.startsWith('-') ? -1 : 1
    const oh = Number(offset.slice(1, 3))
    const om = Number(offset.slice(4, 6))
    if (oh > 14 || om > 59) return null
    offsetMs = sign * (oh * 60 + om) * 60 * 1000
  }
  return new Date(asUtc - offsetMs)
}

export function isValidDuration(startsAt: Date, endsAt: Date): boolean {
  const ms = endsAt.getTime() - startsAt.getTime()
  return ms >= MIN_DURATION_MS && ms <= MAX_DURATION_MS
}

// 정답 공개 시각 = 종료 시각 + 제한 시간
export function revealAt(endsAt: Date): Date {
  return new Date(endsAt.getTime() + LIMIT_MS)
}

// 정답 공개 시각이 되었는지. now는 서버 시각(브라우저 시각을 쓰지 않음)
export function isRevealed(endsAt: Date, now: Date): boolean {
  return now.getTime() >= revealAt(endsAt).getTime()
}

// DB(PostgREST)가 주는 시각 글자. 예: 2026-12-07T07:48:16.952903+00:00(초 아래 0~6자리, 끝은 Z나 ±hh:mm)
const DB_TIME_RE = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6})\d*)?(Z|[+-]\d{2}(?::?\d{2})?)$/

// 시각 글자를 1970-01-01T00:00:00Z부터의 마이크로초로 바꿈
// Date는 0.001초까지만 다뤄 그 아래를 버림. 그 값끼리 빼면 걸린 시간이 1초 많게 나올 수 있어(12/7 사례 7) 따로 셈
export function epochMicros(value: string): number {
  const m = DB_TIME_RE.exec(value.trim())
  if (!m) {
    const ms = Date.parse(value)
    if (Number.isNaN(ms)) throw new Error(`시각을 읽지 못함: ${value}`)
    return ms * 1000
  }
  const [, date, time, frac = '', zone] = m
  const z = zone === 'Z' ? 'Z' : zone.length === 3 ? `${zone}:00` : `${zone.slice(0, 3)}:${zone.slice(-2)}`
  const ms = Date.parse(`${date}T${time}${z}`)
  if (Number.isNaN(ms)) throw new Error(`시각을 읽지 못함: ${value}`)
  return ms * 1000 + Number(frac.padEnd(6, '0'))
}

// 문제 풀이에 걸린 시간(공고 2.2절 6번): submitted_at - started_at을 초로, 소수점 아래 버림
// DB의 floor(extract(epoch from submitted_at - started_at))와 같은 값이 되게 DB 시각 글자를 그대로 받음
export function elapsedSeconds(startedAt: string, submittedAt: string): number {
  const micros = epochMicros(submittedAt) - epochMicros(startedAt)
  return Math.max(0, Math.floor(micros / 1_000_000))
}

// 5분 이하에 제출하면 제시간, 5분을 넘으면 지각(PRD 6장 4번)
export function isLate(startedAt: Date, submittedAt: Date): boolean {
  return submittedAt.getTime() - startedAt.getTime() > LIMIT_MS
}

// 화면에 보일 한국 시각: 2026-12-15 09:00. 한국은 서머타임이 없어 +9시간으로 고정함
export function formatKst(d: Date): string {
  const k = new Date(d.getTime() + KST_OFFSET_MS)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`
}
