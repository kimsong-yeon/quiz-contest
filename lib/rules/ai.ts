// AI 응답(JSON 글)에서 문항 초안을 꺼냄(공고 2.5절, 설계 7.3항)
// 구조가 맞는 문항만 남기고, 하나도 없으면 null. 승인 조건은 여기서 보지 않음(승인할 때 checkApprovable이 봄)

export type DraftInput = {
  body: string
  choices: string[]
  correct: number
  criterion: string
  evidence: string
}

function stripFence(raw: string): string {
  const t = raw.trim()
  const m = /^```[a-zA-Z]*\s*\n([\s\S]*?)\n?```$/.exec(t)
  return m ? m[1].trim() : t
}

function isText(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== ''
}

function toDraft(v: unknown): DraftInput | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  if (!isText(o.body) || !isText(o.evidence)) return null
  if (!Array.isArray(o.choices) || o.choices.length !== 4 || !o.choices.every(isText)) return null
  if (typeof o.correct !== 'number' || !Number.isInteger(o.correct) || o.correct < 1 || o.correct > 4) return null
  if (o.criterion !== undefined && o.criterion !== null && typeof o.criterion !== 'string') return null
  return {
    body: o.body.trim(),
    choices: (o.choices as string[]).map((c) => c.trim()),
    correct: o.correct,
    criterion: typeof o.criterion === 'string' ? o.criterion.trim() : '',
    evidence: o.evidence.trim(),
  }
}

export function parseDrafts(raw: string): DraftInput[] | null {
  let data: unknown
  try {
    data = JSON.parse(stripFence(raw))
  } catch {
    return null
  }
  const list = (data as { questions?: unknown })?.questions
  if (!Array.isArray(list)) return null
  const drafts = list.map(toDraft).filter((d): d is DraftInput => d !== null)
  return drafts.length > 0 ? drafts : null
}
