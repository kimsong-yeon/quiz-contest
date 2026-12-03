import { describe, expect, it } from 'vitest'
import { makeLayout, toOriginalChoice, type Layout } from '../../lib/rules/shuffle'

describe('makeLayout', () => {
  it('문항을 빠짐없이 한 번씩 담고, 선택지 순서는 1~4를 한 번씩 담음', () => {
    const L = makeLayout(['q1', 'q2', 'q3'])
    expect(L.map((x) => x.questionId).sort()).toEqual(['q1', 'q2', 'q3'])
    L.forEach((x) => expect([...x.choiceOrder].sort()).toEqual([1, 2, 3, 4]))
  })

  it('주어진 난수로 섞음(피셔-예이츠)', () => {
    const alwaysZero = () => 0
    const L = makeLayout(['q1', 'q2', 'q3'], alwaysZero)
    expect(L.map((x) => x.questionId)).toEqual(['q2', 'q3', 'q1'])
    expect(L[0].choiceOrder).toEqual([2, 3, 4, 1])
  })

  it('여러 번 만들면 순서가 달라짐(난수를 씀)', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `q${i}`)
    const orders = new Set(Array.from({ length: 20 }, () => makeLayout(ids).map((x) => x.questionId).join()))
    expect(orders.size).toBeGreaterThan(1)
  })
})

describe('toOriginalChoice', () => {
  const fixed: Layout = [{ questionId: 'q1', choiceOrder: [3, 1, 4, 2] }]

  it('화면 자리 번호를 섞기 전 번호로 바꿈', () => {
    expect(toOriginalChoice(fixed, 'q1', 1)).toBe(3)
    expect(toOriginalChoice(fixed, 'q1', 4)).toBe(2)
  })

  it('없는 자리나 문항이면 null', () => {
    expect(toOriginalChoice(fixed, 'q1', 5)).toBeNull()
    expect(toOriginalChoice(fixed, 'q1', 0)).toBeNull()
    expect(toOriginalChoice(fixed, 'q1', 1.5)).toBeNull()
    expect(toOriginalChoice(fixed, 'q9', 1)).toBeNull()
  })
})
