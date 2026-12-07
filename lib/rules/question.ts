// 자료와 문항 입력(공고 2.5절, 2.6.4, 2.6.5, 설계 7.2항). 서버와 시험이 함께 씀
// 승인 조건 자체는 approval.ts의 checkApprovable이 봄. DB의 T4, T8과 길이 제약이 한 번 더 막음
import { containsEvidence, norm, type QuestionInput } from './approval'

export const MIN_APPROVED = 5 // 응시를 시작하려면 승인 문항이 5~20개여야 함(공고 2.2절 3번)
export const MAX_APPROVED = 20 // 응시 시작 검사에만 씀. 승인 개수 자체에는 상한이 없음(공고 2.2절 3번, 12/7 바꿈)
export const MAX_QUESTIONS = 100 // 대회마다 문항(초안 포함) 상한(설계 10장)
export const SOURCE_TEXT_MAX = 20000 // DB의 source_text 길이 제약과 같음
export const SOURCE_ORIGIN_MAX = 500 // DB의 source_origin 길이 제약과 같음

type FormLike = { get(name: string): FormDataEntryValue | null }

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '')

// DB의 char_length와 같게 글자(코드 포인트) 수로 셈
const charLength = (s: string) => [...s].length

// 문항 양식의 칸 이름: body, choice_1~choice_4, correct, criterion, evidence, evidence_source
// 정답은 1~4 한 글자만 숫자로 읽음. 아니면 NaN이 되어 checkStructure가 걸러 냄
export function questionFromForm(form: FormLike): QuestionInput {
  const c = text(form.get('correct')).trim()
  return {
    body: norm(text(form.get('body'))),
    choices: [1, 2, 3, 4].map((i) => norm(text(form.get(`choice_${i}`)))),
    correct: /^[1-4]$/.test(c) ? Number(c) : Number.NaN,
    criterion: norm(text(form.get('criterion'))),
    evidence: norm(text(form.get('evidence'))),
    evidenceSource: norm(text(form.get('evidence_source'))),
  }
}

export type SourceInput =
  | { ok: true; sourceText: string; sourceOrigin: string }
  | { ok: false; result: string }

export function parseSourceInput(
  sourceText: FormDataEntryValue | null,
  sourceOrigin: FormDataEntryValue | null,
): SourceInput {
  if (typeof sourceText !== 'string' || typeof sourceOrigin !== 'string') {
    return { ok: false, result: '막힘: 자료와 자료 출처는 글로 넣어 주세요' }
  }
  const t = norm(sourceText)
  const o = norm(sourceOrigin)
  if (charLength(t) > SOURCE_TEXT_MAX) return { ok: false, result: `막힘: 자료는 ${SOURCE_TEXT_MAX}자까지입니다` }
  if (charLength(o) > SOURCE_ORIGIN_MAX) return { ok: false, result: `막힘: 자료 출처는 ${SOURCE_ORIGIN_MAX}자까지입니다` }
  return { ok: true, sourceText: t, sourceOrigin: o }
}

// 새 자료에 들어 있지 않은 근거 문장(이미 승인한 문항의 근거를 넘김)
export function missingEvidence(newSource: string, approvedEvidences: string[]): string[] {
  return approvedEvidences.filter((e) => !containsEvidence(newSource, e))
}
