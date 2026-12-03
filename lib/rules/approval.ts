// 문항 구조와 승인 조건(공고 2.5절 3번, PRD R-25, 설계 7.2항)

export const SUPERLATIVES = ['가장', '최초', '최고', '제일', '최대', '최소'] as const
export const BODY_MAX = 1000
export const CHOICE_MAX = 200
export const META_MAX = 1000 // 판단 기준, 근거 문장, 근거의 출처

export type QuestionInput = {
  body: string
  choices: string[]
  correct: number
  criterion: string
  evidence: string
  evidenceSource: string
}

// 줄바꿈을 \n으로 맞추고 앞뒤 공백을 뺌. 저장하기 전에도 이 함수로 정리함
export function norm(s: string | null | undefined): string {
  return (s ?? '').replace(/\r\n?/g, '\n').trim()
}

// 근거 문장이 자료 안에 글자 그대로 들어 있는지(빈 근거는 false)
export function containsEvidence(sourceText: string, evidence: string): boolean {
  const e = norm(evidence)
  return e !== '' && norm(sourceText).includes(e)
}

// 저장(question-save)할 때 보는 구조: 본문, 선택지 4개, 정답 1~4, 길이 상한
export function checkStructure(q: QuestionInput): string[] {
  const errors: string[] = []
  const body = norm(q.body)
  if (body === '') errors.push('본문을 넣어 주세요')
  if (body.length > BODY_MAX) errors.push(`본문은 ${BODY_MAX}자까지입니다`)
  if (!Array.isArray(q.choices) || q.choices.length !== 4) {
    errors.push('선택지는 4개여야 합니다')
  } else {
    if (q.choices.some((c) => norm(c) === '')) errors.push('빈 선택지가 있습니다')
    if (q.choices.some((c) => norm(c).length > CHOICE_MAX)) errors.push(`선택지는 ${CHOICE_MAX}자까지입니다`)
  }
  if (!Number.isInteger(q.correct) || q.correct < 1 || q.correct > 4) errors.push('정답은 1~4 가운데 하나여야 합니다')
  for (const [label, value] of [
    ['판단 기준', q.criterion],
    ['근거 문장', q.evidence],
    ['근거의 출처', q.evidenceSource],
  ] as const) {
    if (norm(value).length > META_MAX) errors.push(`${label}은 ${META_MAX}자까지입니다`)
  }
  return errors
}

// 승인(question-approve)할 때 보는 조건. 빈 배열이면 승인할 수 있음
export function checkApprovable(q: QuestionInput, sourceText: string): string[] {
  const errors = checkStructure(q)
  const choices = Array.isArray(q.choices) ? q.choices.map(norm) : []

  const texts = [norm(q.body), ...choices]
  const found = SUPERLATIVES.filter((w) => texts.some((t) => t.includes(w)))
  if (found.length > 0 && norm(q.criterion) === '') {
    errors.push(`최상급 표현(${found.join(', ')})이 있어 판단 기준을 적어야 합니다`)
  }

  const evidence = norm(q.evidence)
  if (evidence === '') {
    errors.push('근거 문장을 넣어 주세요')
  } else if (!containsEvidence(sourceText, evidence)) {
    errors.push('근거 문장이 대회의 자료에 그대로 들어 있지 않습니다')
  }

  if (norm(q.evidenceSource) === '') errors.push('근거의 출처를 넣어 주세요')

  if (choices.length === 4 && new Set(choices).size !== 4) errors.push('선택지 4개가 서로 달라야 합니다')

  return errors
}
