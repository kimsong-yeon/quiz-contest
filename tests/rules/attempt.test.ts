import { describe, expect, it } from 'vitest'
import {
  TIME_OVER,
  formatRemaining,
  leaveMessage,
  leaveStep,
  type LeaveEvent,
  parseLayout,
  remainingMs,
  shownChoices,
  shownPosition,
  startWindow,
  submitResult,
  toSubmitAnswers,
} from '../../lib/rules/attempt'
import type { Layout } from '../../lib/rules/shuffle'
import { LIMIT_MS } from '../../lib/rules/time'

const layout: Layout = [
  { questionId: 'q1', choiceOrder: [3, 1, 4, 2] },
  { questionId: 'q2', choiceOrder: [1, 2, 3, 4] },
]

describe('parseLayout', () => {
  it('DB의 layout(jsonb)을 읽음', () => {
    expect(parseLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout)
  })

  it('모양이 틀리면 null', () => {
    expect(parseLayout(null)).toBeNull()
    expect(parseLayout({})).toBeNull()
    expect(parseLayout([{ questionId: 'q1', choiceOrder: [1, 2, 3] }])).toBeNull()
    expect(parseLayout([{ questionId: 'q1', choiceOrder: [1, 1, 2, 3] }])).toBeNull()
    expect(parseLayout([{ questionId: 7, choiceOrder: [1, 2, 3, 4] }])).toBeNull()
    expect(parseLayout([{ questionId: 'q1', choiceOrder: [1, 2, 3, 4] }, { questionId: 'q1', choiceOrder: [1, 2, 3, 4] }])).toBeNull()
  })
})

describe('shownChoices', () => {
  it('화면 자리 순서로 선택지 글을 늘어놓음', () => {
    expect(shownChoices(['가', '나', '다', '라'], [3, 1, 4, 2])).toEqual(['다', '가', '라', '나'])
  })
})

describe('shownPosition', () => {
  it('저장된 섞기 전 번호를 화면 자리 번호로 바꿈', () => {
    expect(shownPosition(layout, 'q1', 3)).toBe(1)
    expect(shownPosition(layout, 'q1', 2)).toBe(4)
  })

  it('없는 문항이나 번호면 null', () => {
    expect(shownPosition(layout, 'q9', 1)).toBeNull()
    expect(shownPosition(layout, 'q1', 5)).toBeNull()
  })
})

describe('toSubmitAnswers', () => {
  it('화면 자리 번호를 섞기 전 번호로 바꿔 DB 함수 형식으로 만듦', () => {
    expect(
      toSubmitAnswers(layout, [
        { questionId: 'q1', position: 1 },
        { questionId: 'q2', position: 4 },
      ]),
    ).toEqual([
      { question_id: 'q1', choice: 3 },
      { question_id: 'q2', choice: 4 },
    ])
  })

  it('이 응시에 없는 문항, 틀린 자리 번호, 모양이 틀린 값은 버림', () => {
    expect(
      toSubmitAnswers(layout, [
        { questionId: 'q9', position: 1 },
        { questionId: 'q1', position: 0 },
        { questionId: 'q1', position: 2.5 },
        { questionId: 'q2', position: '2' },
        null,
        'q1',
      ]),
    ).toEqual([])
    expect(toSubmitAnswers(layout, 'q1=1')).toEqual([])
    expect(toSubmitAnswers(layout, null)).toEqual([])
  })

  it('같은 문항이 여러 번 오면 마지막 것만 씀', () => {
    expect(
      toSubmitAnswers(layout, [
        { questionId: 'q2', position: 1 },
        { questionId: 'q2', position: 3 },
      ]),
    ).toEqual([{ question_id: 'q2', choice: 3 }])
  })
})

describe('submitResult', () => {
  it('제시간 제출은 「제출」로 시작함', () => {
    expect(submitResult(3, false)).toBe('제출: 점수 3점')
  })

  it('지각 제출은 「지각」으로 시작하고 0점', () => {
    expect(submitResult(0, true)).toBe('지각: 0점(제한 시간이 지났음)')
  })
})

describe('leaveMessage', () => {
  it('공고 2.2절 8번의 예와 같은 글', () => {
    expect(leaveMessage(2)).toBe('응시 화면을 2번 벗어났습니다. 이 횟수는 출제자에게 보입니다.')
  })
})

describe('remainingMs와 formatRemaining', () => {
  const started = Date.UTC(2026, 11, 15, 0, 0, 0)

  it('시작 때부터 5분을 셈', () => {
    expect(remainingMs(started, started)).toBe(LIMIT_MS)
    expect(remainingMs(started, started + 61_000)).toBe(LIMIT_MS - 61_000)
  })

  it('5분이 지나면 0', () => {
    expect(remainingMs(started, started + LIMIT_MS + 15_000)).toBe(0)
  })

  it('분과 초로 보임(초는 올림)', () => {
    expect(formatRemaining(LIMIT_MS)).toBe('5분 00초')
    expect(formatRemaining(239_001)).toBe('4분 00초')
    expect(formatRemaining(5_500)).toBe('0분 06초')
    expect(formatRemaining(0)).toBe(TIME_OVER)
  })
})

describe('startWindow', () => {
  const starts = new Date('2026-12-15T00:00:00Z')
  const ends = new Date('2026-12-15T00:10:00Z')

  it('시작 시각부터 종료 시각 전까지만 열림', () => {
    expect(startWindow(starts, ends, new Date('2026-12-14T23:59:59Z'))).toBe('before')
    expect(startWindow(starts, ends, starts)).toBe('open')
    expect(startWindow(starts, ends, new Date('2026-12-15T00:09:59Z'))).toBe('open')
    expect(startWindow(starts, ends, ends)).toBe('ended')
  })
})

describe('leaveStep(화면 이탈 횟수 판정, 2.2절 8번)', () => {
  // 사건마다 [사건, 그때 화면이 보이고(visible) 포커스가 있는가(present)]
  function countLeaves(events: Array<[LeaveEvent, boolean]>): number {
    let away = false
    let n = 0
    for (const [event, present] of events) {
      const r = leaveStep(away, event, present)
      away = r.away
      if (r.count) n += 1
    }
    return n
  }

  it('Alt+Tab으로 나갔다 돌아온 1번은 1로 셈(12/6 배포 앱에서 관찰한 순서)', () => {
    // 돌아올 때 아직 숨겨진 채 포커스를 받고(focus) 곧 잃은(blur) 뒤 보이게 됨(visible). 그 뒤 응시 화면을 클릭함
    const once: Array<[LeaveEvent, boolean]> = [
      ['focus', true],
      ['blur', false],
      ['hidden', false],
      ['focus', false],
      ['blur', false],
      ['visible', false],
      ['focus', true],
    ]
    expect(countLeaves(once)).toBe(1)
    expect(countLeaves([...once, ...once.slice(1)])).toBe(2)
  })

  it('다른 탭으로 갔다 오기(숨겨짐 → 보이게 됨) 2번은 2로 셈', () => {
    const tab: Array<[LeaveEvent, boolean]> = [
      ['hidden', false],
      ['blur', false],
      ['visible', true],
      ['focus', true],
    ]
    expect(countLeaves([...tab, ...tab])).toBe(2)
  })

  it('나가 있는 동안 생긴 사건은 더 세지 않음', () => {
    expect(countLeaves([['blur', false], ['hidden', false], ['blur', false], ['hidden', false]])).toBe(1)
  })

  it('보이고 포커스가 있을 때만 돌아온 것으로 봄', () => {
    expect(leaveStep(true, 'focus', false)).toEqual({ away: true, count: false })
    expect(leaveStep(true, 'visible', false)).toEqual({ away: true, count: false })
    expect(leaveStep(true, 'focus', true)).toEqual({ away: false, count: false })
    expect(leaveStep(false, 'blur', false)).toEqual({ away: true, count: true })
  })
})
