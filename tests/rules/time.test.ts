import { describe, expect, it } from 'vitest'
import {
  LIMIT_MS,
  elapsedSeconds,
  formatKst,
  isLate,
  isValidDuration,
  parseKstInput,
  revealAt,
} from '../../lib/rules/time'

describe('parseKstInput', () => {
  it('오프셋이 없으면 한국 시각으로 해석함(datetime-local 칸)', () => {
    expect(parseKstInput('2026-12-15T09:00')?.toISOString()).toBe('2026-12-15T00:00:00.000Z')
    expect(parseKstInput('2026-12-15T09:00:30')?.toISOString()).toBe('2026-12-15T00:00:30.000Z')
  })

  it('오프셋이 있으면 그대로 해석함(글 칸)', () => {
    expect(parseKstInput('2026-12-15T09:00:00+09:00')?.toISOString()).toBe('2026-12-15T00:00:00.000Z')
    expect(parseKstInput('2026-12-15T09:00:00Z')?.toISOString()).toBe('2026-12-15T09:00:00.000Z')
  })

  it('형식이 틀리거나 없는 날짜면 null', () => {
    expect(parseKstInput('')).toBeNull()
    expect(parseKstInput('어제')).toBeNull()
    expect(parseKstInput('2026-13-40T99:00')).toBeNull()
    expect(parseKstInput('2026-02-30T09:00')).toBeNull()
    expect(parseKstInput('2026-12-15')).toBeNull()
  })
})

describe('대회 길이, 정답 공개, 걸린 시간, 지각', () => {
  const s = new Date('2026-12-15T00:00:00Z')

  it('대회 길이는 6분 이상 24시간 이하', () => {
    expect(isValidDuration(s, new Date(s.getTime() + 6 * 60000))).toBe(true)
    expect(isValidDuration(s, new Date(s.getTime() + 6 * 60000 - 1000))).toBe(false)
    expect(isValidDuration(s, new Date(s.getTime() + 24 * 3600000))).toBe(true)
    expect(isValidDuration(s, new Date(s.getTime() + 24 * 3600000 + 1000))).toBe(false)
    expect(isValidDuration(s, s)).toBe(false)
  })

  it('정답 공개 시각은 종료 시각 + 5분', () => {
    expect(LIMIT_MS).toBe(300000)
    expect(revealAt(s).toISOString()).toBe('2026-12-15T00:05:00.000Z')
  })

  it('걸린 시간은 초 단위, 소수점 아래 버림', () => {
    expect(elapsedSeconds(s, new Date(s.getTime() + 61999))).toBe(61)
    expect(elapsedSeconds(s, new Date(s.getTime() + 999))).toBe(0)
  })

  it('5분 이하는 제시간, 5분을 넘으면 지각', () => {
    expect(isLate(s, new Date(s.getTime() + 300000))).toBe(false)
    expect(isLate(s, new Date(s.getTime() + 300001))).toBe(true)
  })

  it('화면에는 한국 시각으로 보임', () => {
    expect(formatKst(s)).toContain('09:00')
    expect(formatKst(s)).toContain('2026-12-15')
  })
})
