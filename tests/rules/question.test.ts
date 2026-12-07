import { describe, expect, it } from 'vitest'
import { containsEvidence, checkStructure } from '../../lib/rules/approval'
import {
  MAX_APPROVED,
  MAX_QUESTIONS,
  SOURCE_ORIGIN_MAX,
  SOURCE_TEXT_MAX,
  missingEvidence,
  parseSourceInput,
  questionFromForm,
} from '../../lib/rules/question'

function form(values: Record<string, string | File>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(values)) f.append(k, v)
  return f
}

const filled = {
  body: ' 한강이 흘러 들어가는 바다는? ',
  choice_1: '서해',
  choice_2: '동해',
  choice_3: '남해',
  choice_4: '북해',
  correct: '1',
  criterion: '',
  evidence: '한강은 서해로 흐른다.\r\n',
  evidence_source: '시험용 예시 자료',
}

describe('questionFromForm', () => {
  it('양식 칸 이름대로 읽고, 글은 줄바꿈을 \\n으로 맞추고 앞뒤 공백을 뺌', () => {
    expect(questionFromForm(form(filled))).toEqual({
      body: '한강이 흘러 들어가는 바다는?',
      choices: ['서해', '동해', '남해', '북해'],
      correct: 1,
      criterion: '',
      evidence: '한강은 서해로 흐른다.',
      evidenceSource: '시험용 예시 자료',
    })
  })

  it('정답은 1~4 한 글자만 받음. 아니면 구조 검사에서 걸림', () => {
    for (const c of ['1', '2', '3', '4', ' 4 ']) {
      expect(checkStructure(questionFromForm(form({ ...filled, correct: c })))).toEqual([])
    }
    for (const c of ['', '0', '5', '1.5', '2.0', '-1', 'a', '１']) {
      const q = questionFromForm(form({ ...filled, correct: c }))
      expect(checkStructure(q).join()).toContain('정답')
    }
  })

  it('칸이 없거나 파일이면 빈 글로 봄', () => {
    const q = questionFromForm(form({ choice_1: new File(['x'], 'x.txt') }))
    expect(q.body).toBe('')
    expect(q.choices).toEqual(['', '', '', ''])
    expect(checkStructure(q).length).toBeGreaterThan(0)
  })
})

describe('parseSourceInput', () => {
  it('줄바꿈을 \\n으로 맞추고 앞뒤 공백을 빼서 돌려줌', () => {
    expect(parseSourceInput(' 첫 줄\r\n둘째 줄 ', ' 위키백과 ')).toEqual({
      ok: true,
      sourceText: '첫 줄\n둘째 줄',
      sourceOrigin: '위키백과',
    })
  })

  it('빈 자료도 저장할 수 있음', () => {
    expect(parseSourceInput('', '')).toEqual({ ok: true, sourceText: '', sourceOrigin: '' })
  })

  it('자료는 글자 수로 20000자, 출처는 500자까지', () => {
    expect(SOURCE_TEXT_MAX).toBe(20000)
    expect(SOURCE_ORIGIN_MAX).toBe(500)
    expect(parseSourceInput('가'.repeat(20000), '').ok).toBe(true)
    expect(parseSourceInput('😀'.repeat(20000), '').ok).toBe(true)
    const long = parseSourceInput('가'.repeat(20001), '')
    expect(!long.ok && long.result.startsWith('막힘')).toBe(true)
    expect(parseSourceInput('', '가'.repeat(500)).ok).toBe(true)
    const longOrigin = parseSourceInput('', '가'.repeat(501))
    expect(!longOrigin.ok && longOrigin.result.startsWith('막힘')).toBe(true)
  })

  it('글이 아니면 막힘', () => {
    for (const [t, o] of [[null, ''], ['', null], [new File(['x'], 'x.txt'), '']] as const) {
      const r = parseSourceInput(t, o)
      expect(!r.ok && r.result.startsWith('막힘')).toBe(true)
    }
  })
})

describe('missingEvidence', () => {
  const source = '한강은 서해로 흐른다.\n서울 구간에는 다리가 30개 넘게 있다.'

  it('새 자료에 근거 문장이 없는 것만 돌려줌', () => {
    expect(missingEvidence(source, ['한강은 서해로 흐른다.', '다리가 30개 넘게'])).toEqual([])
    expect(missingEvidence('한강은 서해로 흐른다.', ['한강은 서해로 흐른다.', '다리가 30개 넘게'])).toEqual([
      '다리가 30개 넘게',
    ])
    expect(missingEvidence('', ['한강은 서해로 흐른다.'])).toEqual(['한강은 서해로 흐른다.'])
  })

  it('줄바꿈 형식이 달라도 같은 글이면 들어 있음으로 봄', () => {
    expect(containsEvidence(source.replace(/\n/g, '\r\n'), '한강은 서해로 흐른다.\n서울')).toBe(true)
    expect(containsEvidence(source, '   ')).toBe(false)
  })
})

describe('상한', () => {
  it('응시 시작에 필요한 승인 문항은 20개 이하, 대회마다 문항은 100개까지', () => {
    expect(MAX_APPROVED).toBe(20)
    expect(MAX_QUESTIONS).toBe(100)
  })
})
