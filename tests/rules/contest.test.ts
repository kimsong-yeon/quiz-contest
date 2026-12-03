import { describe, expect, it } from 'vitest'
import { contestAudience, isUuid, parseContestInput } from '../../lib/rules/contest'

// 시험의 「지금」: 2026-12-03 12:00 KST
const NOW = new Date('2026-12-03T03:00:00Z')

function blocked(r: ReturnType<typeof parseContestInput>): boolean {
  return !r.ok && r.result.startsWith('막힘')
}

describe('parseContestInput', () => {
  it('오프셋 없는 시각은 한국 시각으로 읽고, 이름의 앞뒤 빈칸을 뗌(R-13)', () => {
    const r = parseContestInput('  기말 퀴즈 ', '2026-12-15T09:00', '2026-12-15T09:10', NOW)
    expect(r).toEqual({
      ok: true,
      title: '기말 퀴즈',
      startsAt: new Date('2026-12-15T00:00:00Z'),
      endsAt: new Date('2026-12-15T00:10:00Z'),
    })
  })

  it('오프셋이 있는 값(글 칸 형식)도 받음(공고 2.6.10)', () => {
    const r = parseContestInput('퀴즈', '2026-12-15T09:00:00+09:00', '2026-12-15T09:10:00+09:00', NOW)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.startsAt.toISOString()).toBe('2026-12-15T00:00:00.000Z')
  })

  it('대회 이름은 글자 수로 1~100자', () => {
    expect(parseContestInput('가'.repeat(100), '2026-12-15T09:00', '2026-12-15T09:10', NOW).ok).toBe(true)
    expect(blocked(parseContestInput('가'.repeat(101), '2026-12-15T09:00', '2026-12-15T09:10', NOW))).toBe(true)
    // 이모지 하나는 DB의 char_length로 1자
    expect(parseContestInput('😀'.repeat(100), '2026-12-15T09:00', '2026-12-15T09:10', NOW).ok).toBe(true)
    for (const title of [null, '', '   ', new File(['x'], 'x.txt')]) {
      expect(blocked(parseContestInput(title, '2026-12-15T09:00', '2026-12-15T09:10', NOW))).toBe(true)
    }
  })

  it('시각 형식이 틀리거나 없는 날짜면 막힘', () => {
    for (const v of [null, '', '2026-12-15 09:00', '2026/12/15T09:00', '2026-02-30T09:00', '2026-12-15T24:00', new File(['x'], 'x.txt')]) {
      expect(blocked(parseContestInput('퀴즈', v, '2026-12-15T09:10', NOW))).toBe(true)
      expect(blocked(parseContestInput('퀴즈', '2026-12-15T09:00', v, NOW))).toBe(true)
    }
  })

  it('시작 시각은 지금 이후여야 함(R-11)', () => {
    // 지금(12:00 KST)과 같거나 이전이면 막힘
    expect(blocked(parseContestInput('퀴즈', '2026-12-03T12:00', '2026-12-03T12:10', NOW))).toBe(true)
    expect(blocked(parseContestInput('퀴즈', '2026-12-03T11:59', '2026-12-03T12:10', NOW))).toBe(true)
    expect(blocked(parseContestInput('퀴즈', '2025-12-15T09:00', '2025-12-15T09:10', NOW))).toBe(true)
    // 1분 뒤는 됨
    expect(parseContestInput('퀴즈', '2026-12-03T12:01', '2026-12-03T12:11', NOW).ok).toBe(true)
  })

  it('대회 길이는 6분 이상 24시간 이하(R-12)', () => {
    const at = (ends: string) => parseContestInput('퀴즈', '2026-12-15T09:00', ends, NOW)
    expect(blocked(at('2026-12-15T09:05'))).toBe(true) // 5분
    expect(at('2026-12-15T09:06').ok).toBe(true) // 6분
    expect(at('2026-12-16T09:00').ok).toBe(true) // 24시간
    expect(blocked(at('2026-12-16T09:01'))).toBe(true) // 24시간 1분
    expect(blocked(at('2026-12-16T10:00'))).toBe(true) // 25시간
    expect(blocked(at('2026-12-15T08:50'))).toBe(true) // 종료가 시작보다 앞
  })
})

describe('contestAudience', () => {
  const SETTER = '14f9c011-06ef-45a4-aef7-18e429a9a0be'
  const OTHER = '47275614-189b-40f0-a792-3d9d4b2a091e'

  it('로그인하지 않았거나 역할이 없으면 외부인', () => {
    expect(contestAudience(null, SETTER)).toBe('guest')
    expect(contestAudience({ userId: SETTER, profile: null }, SETTER)).toBe('guest')
  })

  it('그 대회를 연 출제자만 owner', () => {
    expect(contestAudience({ userId: SETTER, profile: { role: 'setter' } }, SETTER)).toBe('owner')
    expect(contestAudience({ userId: OTHER, profile: { role: 'setter' } }, SETTER)).toBe('other-setter')
  })

  it('응시자는 player(번호가 같아도 역할이 응시자면 owner가 아님)', () => {
    expect(contestAudience({ userId: OTHER, profile: { role: 'player' } }, SETTER)).toBe('player')
    expect(contestAudience({ userId: SETTER, profile: { role: 'player' } }, SETTER)).toBe('player')
  })
})

describe('isUuid', () => {
  it('uuid 형식만 받음', () => {
    expect(isUuid('14f9c011-06ef-45a4-aef7-18e429a9a0be')).toBe(true)
    expect(isUuid('14F9C011-06EF-45A4-AEF7-18E429A9A0BE')).toBe(true)
    for (const v of ['', 'abc', '14f9c011-06ef-45a4-aef7-18e429a9a0b', "1' or '1'='1", '14f9c011-06ef-45a4-aef7-18e429a9a0be ']) {
      expect(isUuid(v)).toBe(false)
    }
  })
})
