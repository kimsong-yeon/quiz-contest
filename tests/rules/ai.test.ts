import { describe, expect, it } from 'vitest'
import { parseDrafts } from '../../lib/rules/ai'

const good = {
  body: '한강이 흘러 들어가는 바다는?',
  choices: ['서해', '동해', '남해', '북해'],
  correct: 1,
  criterion: '',
  evidence: '한강은 강원도와 경기도, 서울을 지나 서해로 흐른다.',
}
const one = JSON.stringify({ questions: [good] })

describe('parseDrafts', () => {
  it('올바른 JSON에서 문항을 꺼냄', () => {
    const drafts = parseDrafts(one)
    expect(drafts?.length).toBe(1)
    expect(drafts?.[0]).toEqual(good)
  })

  it('코드 울타리를 벗김', () => {
    expect(parseDrafts('```json\n' + one + '\n```')?.length).toBe(1)
    expect(parseDrafts('```\n' + one + '\n```')?.length).toBe(1)
  })

  it('JSON이 아니면 null', () => {
    expect(parseDrafts('JSON 아님')).toBeNull()
    expect(parseDrafts('')).toBeNull()
    expect(parseDrafts('{"questions": "문항"}')).toBeNull()
  })

  it('구조가 틀린 문항은 버리고, 하나도 없으면 null', () => {
    expect(parseDrafts(JSON.stringify({ questions: [{ ...good, choices: ['a', 'b', 'c'] }] }))).toBeNull()
    expect(parseDrafts(JSON.stringify({ questions: [{ ...good, correct: 7 }] }))).toBeNull()
    expect(parseDrafts(JSON.stringify({ questions: [{ ...good, body: '' }] }))).toBeNull()
    expect(parseDrafts(JSON.stringify({ questions: [{ ...good, correct: 9 }, good] }))?.length).toBe(1)
  })

  it('판단 기준이 없으면 빈 글로 채움', () => {
    const { criterion: _omit, ...noCriterion } = good
    expect(parseDrafts(JSON.stringify({ questions: [noCriterion] }))?.[0].criterion).toBe('')
  })
})
