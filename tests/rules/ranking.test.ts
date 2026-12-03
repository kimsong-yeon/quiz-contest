import { describe, expect, it } from 'vitest'
import { rankRows } from '../../lib/rules/ranking'

describe('rankRows', () => {
  it('점수와 시간이 모두 같으면 같은 순위, 다음은 건너뜀(1, 1, 3)', () => {
    const rows = [
      { name: 'A', score: 3, elapsed: 40 },
      { name: 'B', score: 3, elapsed: 40 },
      { name: 'C', score: 2, elapsed: 10 },
    ]
    expect(rankRows(rows).map((r) => r.rank)).toEqual([1, 1, 3])
  })

  it('점수가 같으면 시간이 짧은 사람이 앞섬', () => {
    const rows = [
      { name: 'A', score: 3, elapsed: 50 },
      { name: 'B', score: 3, elapsed: 40 },
    ]
    expect(rankRows(rows).map((r) => r.name)).toEqual(['B', 'A'])
    expect(rankRows(rows).map((r) => r.rank)).toEqual([1, 2])
  })

  it('1, 2, 2, 4', () => {
    const rows = [
      { name: 'A', score: 5, elapsed: 10 },
      { name: 'B', score: 4, elapsed: 5 },
      { name: 'C', score: 4, elapsed: 5 },
      { name: 'D', score: 4, elapsed: 6 },
    ]
    expect(rankRows(rows).map((r) => r.rank)).toEqual([1, 2, 2, 4])
  })

  it('점수가 같아도 시간이 다르면 다른 순위', () => {
    const rows = [
      { name: 'A', score: 4, elapsed: 5 },
      { name: 'B', score: 4, elapsed: 6 },
    ]
    expect(rankRows(rows).map((r) => r.rank)).toEqual([1, 2])
  })

  it('입력 순서와 상관없이 정렬하고 입력 배열은 바꾸지 않음', () => {
    const rows = [
      { name: 'C', score: 1, elapsed: 9 },
      { name: 'A', score: 5, elapsed: 9 },
    ]
    expect(rankRows(rows).map((r) => r.name)).toEqual(['A', 'C'])
    expect(rows[0].name).toBe('C')
  })

  it('빈 배열', () => {
    expect(rankRows([])).toEqual([])
  })
})
