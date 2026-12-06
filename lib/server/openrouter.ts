import 'server-only'

// 오픈라우터 호출(공고 2.5절, 설계 7.3항). 키는 서버 환경 변수에서만 읽고, 브라우저로 보내지 않음(설계 2.1항)
// 실패하면 AiDraftError를 던짐. 까닭(reason)은 화면에 보여도 되는 글이며, 키나 응답 원문은 넣지 않음
import { buildDraftMessages, DRAFT_COUNT, parseDrafts, type DraftInput } from '../rules/ai'

export const AI_TIMEOUT_MS = 20_000 // 설계 7.3항: 시간 초과 20초

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'

export class AiDraftError extends Error {
  constructor(readonly reason: string) {
    super(reason)
    this.name = 'AiDraftError'
  }
}

type ChatResponse = {
  error?: unknown
  choices?: { message?: { content?: unknown } }[]
}

// 자료로 문항 초안을 만듦. 구조가 맞는 문항만 DRAFT_COUNT개까지 돌려줌
export async function generateDrafts(sourceText: string): Promise<DraftInput[]> {
  const key = process.env.OPENROUTER_API_KEY
  const model = process.env.OPENROUTER_MODEL
  if (!key || !model) throw new AiDraftError('AI 키나 모델이 서버에 설정되어 있지 않습니다')

  let data: ChatResponse
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: buildDraftMessages(sourceText),
        // 추론 모델이라 답보다 추론에 토큰을 먼저 씀(설계 11장). 넉넉히 주고 추론은 낮게 함
        max_tokens: 4000,
        temperature: 0.2,
        reasoning: { effort: 'low' },
        response_format: { type: 'json_object' },
      }),
      // 응답 본문을 다 읽을 때까지 20초 안에 끝나야 함
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      cache: 'no-store',
    })
    if (!res.ok) throw new AiDraftError(`AI 서비스가 오류를 돌려주었습니다(HTTP ${res.status})`)
    data = (await res.json()) as ChatResponse
  } catch (e) {
    if (e instanceof AiDraftError) throw e
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      throw new AiDraftError(`AI 응답이 ${AI_TIMEOUT_MS / 1000}초 안에 오지 않았습니다`)
    }
    if (e instanceof SyntaxError) throw new AiDraftError('AI 응답을 읽지 못했습니다')
    throw new AiDraftError('AI 서비스에 연결하지 못했습니다')
  }

  // 오픈라우터는 HTTP 200이어도 본문에 error를 담아 보낼 때가 있음
  if (data.error) throw new AiDraftError('AI 서비스가 오류를 돌려주었습니다')
  const content = data.choices?.[0]?.message?.content
  if (typeof content !== 'string' || content.trim() === '') throw new AiDraftError('AI 응답이 비어 있습니다')

  const drafts = parseDrafts(content)
  if (!drafts) throw new AiDraftError('AI 응답이 문항 JSON 형식이 아닙니다')
  return drafts.slice(0, DRAFT_COUNT)
}
