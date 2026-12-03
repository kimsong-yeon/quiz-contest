import { describe, expect, it } from 'vitest'
import { SUPERLATIVES, checkApprovable, checkStructure, type QuestionInput } from '../../lib/rules/approval'

const source = [
  '한강은 강원도와 경기도, 서울을 지나 서해로 흐른다.',
  '서울 구간의 한강에는 다리가 30개 넘게 놓여 있다.',
].join('\n')

const base: QuestionInput = {
  body: '한강이 흘러 들어가는 바다는?',
  choices: ['서해', '동해', '남해', '북해'],
  correct: 1,
  criterion: '',
  evidence: '한강은 강원도와 경기도, 서울을 지나 서해로 흐른다.',
  evidenceSource: '시험용 예시 자료(클로드가 지어 쓴 글)',
}

describe('checkApprovable', () => {
  it('규칙을 모두 지키면 빈 배열', () => {
    expect(checkApprovable(base, source)).toEqual([])
  })

  it('최상급 표현이 있으면 판단 기준이 있어야 함(본문, 선택지 모두)', () => {
    expect(SUPERLATIVES).toEqual(['가장', '최초', '최고', '제일', '최대', '최소'])
    expect(checkApprovable({ ...base, body: '가장 긴 강은?', criterion: '' }, source).join()).toContain('판단 기준')
    expect(checkApprovable({ ...base, choices: ['최초', 'b', 'c', 'd'], criterion: '' }, source).join()).toContain('판단 기준')
    expect(checkApprovable({ ...base, body: '가장 긴 강은?', criterion: '   ' }, source).join()).toContain('판단 기준')
    expect(checkApprovable({ ...base, body: '가장 긴 강은?', criterion: '길이, 2024년 기준' }, source)).toEqual([])
  })

  it('근거 문장은 자료 안에 글자 그대로 있어야 함', () => {
    expect(checkApprovable({ ...base, evidence: '자료에 없는 문장' }, source).join()).toContain('근거 문장')
    expect(checkApprovable({ ...base, evidence: '  ' }, source).join()).toContain('근거 문장')
    expect(checkApprovable({ ...base, evidence: '  ' + base.evidence + '\n' }, source)).toEqual([])
    expect(checkApprovable(base, source.replace(/\n/g, '\r\n'))).toEqual([])
    expect(checkApprovable(base, '').join()).toContain('근거 문장')
  })

  it('근거의 출처가 있어야 함', () => {
    expect(checkApprovable({ ...base, evidenceSource: ' ' }, source).join()).toContain('근거의 출처')
  })

  it('선택지 4개가 서로 달라야 함(앞뒤 공백 무시)', () => {
    expect(checkApprovable({ ...base, choices: ['a', 'b', 'a ', 'c'] }, source).join()).toContain('선택지')
  })

  it('어긴 조건을 모두 알려 줌', () => {
    const errors = checkApprovable({ ...base, body: '최대 수심은?', evidence: '', evidenceSource: '' }, source)
    expect(errors.length).toBe(3)
  })
})

describe('checkStructure', () => {
  it('구조가 맞으면 빈 배열', () => {
    expect(checkStructure(base)).toEqual([])
  })

  it('본문, 선택지 4개, 정답 1~4를 검사함', () => {
    expect(checkStructure({ ...base, body: '' }).length).toBeGreaterThan(0)
    expect(checkStructure({ ...base, choices: ['a', 'b', 'c'] }).length).toBeGreaterThan(0)
    expect(checkStructure({ ...base, choices: ['a', 'b', 'c', ' '] }).length).toBeGreaterThan(0)
    expect(checkStructure({ ...base, correct: 5 }).length).toBeGreaterThan(0)
    expect(checkStructure({ ...base, correct: 0 }).length).toBeGreaterThan(0)
    expect(checkStructure({ ...base, correct: 1.5 }).length).toBeGreaterThan(0)
  })
})
