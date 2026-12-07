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
    expect(elapsedSeconds('2026-12-15T00:00:00.000Z', '2026-12-15T00:01:01.999Z')).toBe(61)
    expect(elapsedSeconds('2026-12-15T00:00:00.000Z', '2026-12-15T00:00:00.999Z')).toBe(0)
  })

  // 12/7 사례 7: DB(PostgREST)가 주는 시각 글자는 마이크로초 6자리와 +00:00을 붙임
  it('걸린 시간은 DB 시각 글자의 마이크로초까지 빼고 나서 버림', () => {
    expect(elapsedSeconds('2026-12-07T00:00:00.000900+00:00', '2026-12-07T00:00:18.000300+00:00')).toBe(17)
    expect(elapsedSeconds('2026-12-07T00:00:00.999900+00:00', '2026-12-07T00:01:00.999100+00:00')).toBe(59)
    expect(elapsedSeconds('2026-12-07T07:48:16.952903+00:00', '2026-12-07T07:48:34.637677+00:00')).toBe(17)
    expect(elapsedSeconds('2026-12-07T00:00:00.999999+00:00', '2026-12-07T00:00:01.999998+00:00')).toBe(0)
  })

  it('걸린 시간: 소수점이 없거나 자리 수가 달라도 읽고, 시간대 표시를 반영함', () => {
    expect(elapsedSeconds('2026-12-07T00:00:00+00:00', '2026-12-07T00:00:30.5+00:00')).toBe(30)
    expect(elapsedSeconds('2026-12-07T09:00:00.000000+09:00', '2026-12-07T00:00:42.000001Z')).toBe(42)
  })

  it('걸린 시간: 제출이 시작보다 앞서면 0, 읽을 수 없는 글자면 오류', () => {
    expect(elapsedSeconds('2026-12-07T00:00:10.000000+00:00', '2026-12-07T00:00:09.000000+00:00')).toBe(0)
    expect(() => elapsedSeconds('시각 아님', '2026-12-07T00:00:09+00:00')).toThrow()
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
