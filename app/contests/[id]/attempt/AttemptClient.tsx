'use client'

// S6 응시 화면의 브라우저 쪽(설계 7.4항)
// - 문항 전체를 1개 화면에 보임. 문항마다 attempt-question 1개, 그 안에 answer-choice 4개(2.6.6, 12/4 보완). 「다음」 단추 없음
// - 답을 고를 때마다 서버에 저장함. 새로 고침해도 고른 답이 남음
// - 남은 시간은 서버가 준 시작 시각과 서버 현재 시각으로 셈. 0이 되어도 고르고 낼 수 있음(지각, 자동 제출 없음)
// - 화면을 벗어날 때(다른 탭, 다른 창) 1번씩 서버에 기록하고 돌려받은 횟수를 보임(2.2절 8번)
// 막는 판정(제출 한 번, 지각, 남의 응시)은 서버 액션과 DB가 함. 이 화면의 비활성은 그 위에 더한 표시임
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { recordLeave, saveChoice, submitAttempt } from '../../../../lib/server/actions/attempt'
import type { AttemptQuestion } from '../../../../lib/server/queries'
import {
  LEAVE_START,
  TIME_OVER,
  formatRemaining,
  leaveMessage,
  leaveStep,
  remainingMs,
  type LeaveEvent,
  type LeaveState,
} from '../../../../lib/rules/attempt'

const isProblem = (result: string) => result.startsWith('막힘') || result.startsWith('실패')

export default function AttemptClient({
  contestId,
  questions,
  startedAt,
  serverNow,
  leaveCount: initialLeaveCount,
}: {
  contestId: string
  questions: AttemptQuestion[]
  startedAt: number
  serverNow: number
  leaveCount: number
}) {
  const [answers, setAnswers] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {}
    for (const q of questions) if (q.selected !== null) init[q.questionId] = q.selected
    return init
  })
  const [result, setResult] = useState('')
  const [leaveCount, setLeaveCount] = useState(initialLeaveCount)
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [now, setNow] = useState(serverNow)
  // 제출 단추를 누른 뒤에는 답 저장과 이탈 기록을 보내지 않음
  const lockedRef = useRef(false)
  // 답 저장은 차례대로 보냄(늦게 보낸 답이 먼저 저장되지 않게 함)
  const saveChain = useRef<Promise<void>>(Promise.resolve())

  // 남은 시간: 서버 시각과 이 컴퓨터 시각의 차이를 빼고 셈
  useEffect(() => {
    const offset = serverNow - Date.now()
    setNow(Date.now() + offset)
    const timer = setInterval(() => setNow(Date.now() + offset), 1000)
    return () => clearInterval(timer)
  }, [serverNow])

  // 화면 이탈: 숨겨지거나(visibilitychange) 창이 포커스를 잃으면(blur) 1번만 셈
  // 다시 셀 수 있게 푸는 것은 화면이 보이고 포커스도 있을 때만 하고, 돌아온 직후에 잠깐 잃은 포커스는 세지 않음(leaveStep, 12/6 고침)
  useEffect(() => {
    let leave: LeaveState = LEAVE_START
    const on = (event: LeaveEvent) => {
      const present = document.visibilityState === 'visible' && document.hasFocus()
      const r = leaveStep(leave, event, present, Date.now())
      leave = r.state
      if (!r.count || lockedRef.current) return
      recordLeave(contestId)
        .then((res) => {
          if ('count' in res) setLeaveCount(res.count)
        })
        .catch(() => {})
    }
    const onVisibility = () => on(document.visibilityState === 'hidden' ? 'hidden' : 'visible')
    const onBlur = () => on('blur')
    const onFocus = () => on('focus')
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
    }
  }, [contestId])

  function choose(questionId: string, position: number) {
    if (lockedRef.current) return
    setAnswers((a) => ({ ...a, [questionId]: position }))
    saveChain.current = saveChain.current.then(async () => {
      if (lockedRef.current) return
      try {
        const r = await saveChoice(contestId, questionId, position)
        if (!lockedRef.current && isProblem(r.result)) setResult(r.result)
      } catch {
        if (!lockedRef.current) setResult('실패: 답을 저장하지 못했습니다. 다시 골라 주세요')
      }
    })
  }

  async function submit() {
    if (lockedRef.current) return
    lockedRef.current = true
    setPending(true)
    try {
      const list = Object.entries(answers).map(([questionId, position]) => ({ questionId, position }))
      const r = await submitAttempt(contestId, list)
      setResult(r.result)
      const done = r.result.startsWith('제출') || r.result.startsWith('지각') || r.result.startsWith('막힘: 이미 제출함')
      if (done) setSubmitted(true)
      else lockedRef.current = false
    } catch {
      setResult('실패: 제출하지 못했습니다. 다시 눌러 주세요')
      lockedRef.current = false
    } finally {
      setPending(false)
    }
  }

  const left = remainingMs(startedAt, now)

  return (
    <>
      <p>{left > 0 ? `남은 시간 ${formatRemaining(left)}` : TIME_OVER}</p>
      <p>{leaveMessage(leaveCount)}</p>

      <ol>
        {questions.map((q) => (
          <li key={q.questionId} data-testid="attempt-question">
            <p>{q.body}</p>
            {q.choices.map((c, i) => (
              <label key={i} data-testid="answer-choice" style={{ display: 'block' }}>
                <input
                  type="radio"
                  name={`q_${q.questionId}`}
                  value={i + 1}
                  checked={answers[q.questionId] === i + 1}
                  onChange={() => choose(q.questionId, i + 1)}
                  disabled={submitted}
                />{' '}
                {c}
              </label>
            ))}
          </li>
        ))}
      </ol>

      <p>
        <button data-testid="submit-answers" type="button" onClick={submit} disabled={pending || submitted}>
          답안 제출
        </button>
      </p>
      <p data-testid="result">{result}</p>
      {submitted && (
        <p>
          <Link data-testid="my-answers-link" href={`/contests/${contestId}/my`}>
            내 답안
          </Link>
        </p>
      )}
    </>
  )
}
