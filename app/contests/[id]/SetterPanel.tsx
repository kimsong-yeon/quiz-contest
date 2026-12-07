'use client'

// S5 대회 화면의 출제자 칸(공고 2.6.4, 2.6.5, 설계 8장). 그 대회를 연 출제자에게만 보임(page.tsx가 가림)
// 검사와 저장은 서버 액션이 함. 이 화면의 숨김(시작한 대회, 승인한 문항)은 그 위에 더한 표시임
// - 자료 칸과 문항 칸을 한 양식에 둠. source-save는 자료만, question-save는 문항(자료가 바뀌었으면 자료도)을 저장함
// - ai-draft는 자료 칸의 지금 값으로 AI 초안을 만듦(자료가 바뀌었으면 자료도 저장함)
// - result는 화면에 하나만 두고 가장 최근 결과를 보임
import { useActionState } from 'react'
import { aiDraft, approveQuestion, saveQuestion, saveSource } from '../../../lib/server/actions/question'
import type { SetterQuestion } from '../../../lib/server/queries'

type State = { result: string; at: number; values: Record<string, string> | null }
const initial: State = { result: '', at: 0, values: null }

const QUESTION_FIELDS = [
  'body',
  'choice_1',
  'choice_2',
  'choice_3',
  'choice_4',
  'correct',
  'criterion',
  'evidence',
  'evidence_source',
] as const

// 보낸 값을 남겨 둠. React가 액션 뒤에 양식을 비우므로 기본값으로 다시 넣음
function snapshot(form: FormData): Record<string, string> {
  const values: Record<string, string> = {}
  for (const [k, v] of form.entries()) if (typeof v === 'string') values[k] = v
  return values
}

const blocked = (result: string) => result.startsWith('막힘') || result.startsWith('실패')

// 서버 액션 호출 자체가 던져지면(연결 끊김, 서버 시간 초과 등) 화면이 오류 화면으로 바뀌지 않게 「실패」 글로 바꿈(12/7 Task 11 리뷰)
// AI 초안은 실패해도 손으로 넣는 칸을 안내해야 함(공고 2.5절 2번, 3.1.1 ⑧)
const SEND_FAILED = '실패: 서버에 보내지 못했습니다. 잠시 뒤 다시 하세요'
const AI_SEND_FAILED = '실패: AI 초안을 만들지 못했습니다(서버 연결 오류). 아래 칸에 문항을 직접 넣어 주세요'
async function resultOf(call: () => Promise<{ result: string }>, failed: string): Promise<string> {
  try {
    return (await call()).result
  } catch {
    return failed
  }
}

export default function SetterPanel({
  contestId,
  sourceText,
  sourceOrigin,
  questions,
  started,
}: {
  contestId: string
  sourceText: string
  sourceOrigin: string
  questions: SetterQuestion[]
  started: boolean
}) {
  const [sourceState, sourceAction, sourcePending] = useActionState(
    async (_prev: State, form: FormData): Promise<State> => {
      // contestId는 숨은 입력에서 읽음. 바꿔서 보내도 서버가 대회 주인을 DB에서 다시 확인함
      const result = await resultOf(() => saveSource(String(form.get('contestId') ?? ''), form), SEND_FAILED)
      return { result, at: Date.now(), values: snapshot(form) }
    },
    initial,
  )
  const [questionState, questionAction, questionPending] = useActionState(
    async (_prev: State, form: FormData): Promise<State> => {
      const result = await resultOf(() => saveQuestion(String(form.get('contestId') ?? ''), form), SEND_FAILED)
      const values = snapshot(form)
      if (!blocked(result)) for (const f of QUESTION_FIELDS) values[f] = '' // 저장되면 문항 칸만 비움
      return { result, at: Date.now(), values }
    },
    initial,
  )
  const [approveState, approveAction, approvePending] = useActionState(
    async (_prev: State, form: FormData): Promise<State> => {
      const result = await resultOf(() => approveQuestion(form), SEND_FAILED)
      return { result, at: Date.now(), values: null }
    },
    initial,
  )

  const [aiState, aiAction, aiPending] = useActionState(
    async (_prev: State, form: FormData): Promise<State> => {
      const result = await resultOf(() => aiDraft(String(form.get('contestId') ?? ''), form), AI_SEND_FAILED)
      return { result, at: Date.now(), values: snapshot(form) }
    },
    initial,
  )

  const pending = sourcePending || questionPending || approvePending || aiPending
  const formState = [sourceState, questionState, aiState].reduce((a, b) => (b.at > a.at ? b : a))
  const v: Record<string, string> = formState.values ?? { source_text: sourceText, source_origin: sourceOrigin }
  const latest = [sourceState, questionState, approveState, aiState].reduce((a, b) => (b.at > a.at ? b : a))
  const approvedCount = questions.filter((q) => q.approved).length

  return (
    <section>
      <h2>출제(이 대회의 출제자만 봄)</h2>
      {started ? (
        <p>시작한 대회입니다. 자료와 문항을 고치거나, 문항을 넣거나 승인할 수 없습니다.</p>
      ) : (
        <form key={formState.at}>
          <input type="hidden" name="contestId" value={contestId} />
          <h3>자료</h3>
          <p>
            <label>
              자료(붙여 넣은 글, 20000자까지)
              <br />
              <textarea data-testid="source-text" name="source_text" rows={8} cols={80} defaultValue={v.source_text ?? ''} />
            </label>
          </p>
          <p>
            <label>
              자료 출처(어디서 가져왔는지){' '}
              <input name="source_origin" size={60} defaultValue={v.source_origin ?? ''} />
            </label>
          </p>
          <p>
            <button data-testid="source-save" type="submit" formAction={sourceAction} disabled={pending}>
              자료 저장
            </button>{' '}
            <button data-testid="ai-draft" type="submit" formAction={aiAction} disabled={pending}>
              AI로 문항 초안 만들기
            </button>
          </p>
          <p>
            {aiPending
              ? 'AI가 위 자료로 문항 초안을 만드는 중입니다(20초까지 걸릴 수 있음).'
              : 'AI 초안 단추는 위 자료로 문항 3개를 만들어 초안으로 저장합니다. 실패하면 아래 칸에 문항을 직접 넣어 주세요.'}
          </p>

          <h3>문항 넣기</h3>
          <ul>
            <li>저장하면 초안이 됩니다. 승인한 문항만 대회에서 씁니다.</li>
            <li>
              승인한 문항 {approvedCount}개(응시를 시작하려면 5~20개. 승인은 취소할 수 없으므로 20개를 넘게 승인하면 이
              대회는 응시를 시작할 수 없습니다)
            </li>
          </ul>
          <p>
            <label>
              본문
              <br />
              <textarea data-testid="question-body" name="body" rows={3} cols={80} defaultValue={v.body ?? ''} />
            </label>
          </p>
          {[1, 2, 3, 4].map((i) => (
            <p key={i}>
              <label>
                선택지 {i}{' '}
                <input
                  data-testid={`question-choice-${i}`}
                  name={`choice_${i}`}
                  size={50}
                  defaultValue={v[`choice_${i}`] ?? ''}
                />
              </label>
            </p>
          ))}
          <p>
            <label>
              정답(선택지 번호 1~4){' '}
              <input data-testid="question-correct" name="correct" type="number" defaultValue={v.correct ?? ''} />
            </label>
          </p>
          <p>
            <label>
              판단 기준(본문이나 선택지에 「가장, 최초, 최고, 제일, 최대, 최소」가 있으면 꼭 적음: 무엇으로 잰 것인지, 언제 기준인지)
              <br />
              <input data-testid="question-criterion" name="criterion" size={80} defaultValue={v.criterion ?? ''} />
            </label>
          </p>
          <p>
            <label>
              근거 문장(위 자료에서 그대로 따온 문장)
              <br />
              <textarea
                data-testid="question-evidence"
                name="evidence"
                rows={2}
                cols={80}
                defaultValue={v.evidence ?? ''}
              />
            </label>
          </p>
          <p>
            <label>
              근거의 출처(자료를 어디서 가져왔는지. 숫자는 특히)
              <br />
              <input
                data-testid="question-evidence-source"
                name="evidence_source"
                size={80}
                defaultValue={v.evidence_source ?? ''}
              />
            </label>
          </p>
          <p>
            <button data-testid="question-save" type="submit" formAction={questionAction} disabled={pending}>
              문항 저장(초안)
            </button>
          </p>
        </form>
      )}

      {latest.result !== '' && <p data-testid="result">{latest.result}</p>}

      <h3>문항 목록</h3>
      {questions.length === 0 ? (
        <p>아직 문항이 없습니다.</p>
      ) : (
        <ol>
          {questions.map((q) => (
            <li key={q.id}>
              <p>
                [{q.approved ? '승인' : '초안'}
                {q.origin === 'ai' ? ', AI' : ''}] {q.body}
              </p>
              <ol>
                {q.choices.map((c, i) => (
                  <li key={i}>
                    {c}
                    {q.correct_choice === i + 1 ? ' (정답)' : ''}
                  </li>
                ))}
              </ol>
              <p>판단 기준: {q.criterion === '' ? '(없음)' : q.criterion}</p>
              <p>근거 문장: {q.evidence === '' ? '(없음)' : q.evidence}</p>
              <p>근거의 출처: {q.evidence_source === '' ? '(없음)' : q.evidence_source}</p>
              {!q.approved && !started && (
                <form action={approveAction}>
                  {/* questionId를 바꿔 보내도 서버가 그 문항의 대회 주인을 DB에서 다시 확인함 */}
                  <input type="hidden" name="questionId" value={q.id} />
                  <button data-testid="question-approve" type="submit" disabled={pending}>
                    승인
                  </button>
                </form>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
