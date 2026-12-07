import { describe, expect, it } from 'vitest'
import { LIMIT_MS, isRevealed } from '../../lib/rules/time'
import { leaderboardRows } from '../../lib/rules/ranking'
import {
  FORBIDDEN_BEFORE_REVEAL,
  MY_CHOICE_LABEL,
  NO_CHOICE,
  attemptStatus,
  myAnswerRows,
} from '../../lib/rules/results'
import type { Layout } from '../../lib/rules/shuffle'

describe('isRevealed(정답 공개 시각 = 종료 시각 + 5분)', () => {
  const endsAt = new Date('2026-12-15T01:00:00.000Z')

  it('공개 시각 1밀리초 전에는 공개하지 않음', () => {
    expect(isRevealed(endsAt, new Date(endsAt.getTime() + LIMIT_MS - 1))).toBe(false)
  })

  it('종료 시각이 지났어도 5분이 지나기 전에는 공개하지 않음(제한 시간 안의 응시가 남아 있을 수 있음)', () => {
    expect(isRevealed(endsAt, new Date(endsAt.getTime() + 1))).toBe(false)
  })

  it('공개 시각부터 공개함', () => {
    expect(isRevealed(endsAt, new Date(endsAt.getTime() + LIMIT_MS))).toBe(true)
    expect(isRevealed(endsAt, new Date(endsAt.getTime() + LIMIT_MS + 60_000))).toBe(true)
  })
})

describe('myAnswerRows(내 답안의 행)', () => {
  // q1은 화면에 3, 1, 4, 2번 선택지 순서로 보였음. q2는 섞이지 않음
  const layout: Layout = [
    { questionId: 'q2', choiceOrder: [1, 2, 3, 4] },
    { questionId: 'q1', choiceOrder: [3, 1, 4, 2] },
  ]
  const questions = [
    { id: 'q1', body: '본문1', choices: ['가', '나', '다', '라'], correct_choice: 2 },
    { id: 'q2', body: '본문2', choices: ['A', 'B', 'C', 'D'], correct_choice: 4 },
  ]
  // 답안은 섞기 전 번호로 저장됨
  const responses = [{ question_id: 'q1', choice: 2 }]

  it('자기 layout 순서로 행을 만들고, 고른 선택지는 글로 보임. 고르지 않은 문항은 null', () => {
    const rows = myAnswerRows(layout, questions, responses, false)
    expect(rows?.map((r) => r.questionId)).toEqual(['q2', 'q1'])
    expect(rows?.map((r) => r.body)).toEqual(['본문2', '본문1'])
    expect(rows?.map((r) => r.myChoice)).toEqual([null, '나'])
  })

  it('공개 전에는 정답 번호가 들어와도 정답 글과 맞고 틀림을 내보내지 않음', () => {
    const rows = myAnswerRows(layout, questions, responses, false)
    expect(rows?.map((r) => r.correctChoice)).toEqual([null, null])
    expect(rows?.map((r) => r.correct)).toEqual([null, null])
    expect(JSON.stringify(rows)).not.toContain('"D"')
  })

  it('공개 뒤에는 정답 글과 맞고 틀림을 더함. 고르지 않은 문항은 틀림', () => {
    const rows = myAnswerRows(layout, questions, responses, true)
    expect(rows?.map((r) => r.correctChoice)).toEqual(['D', '나'])
    expect(rows?.map((r) => r.correct)).toEqual([false, true])
  })

  it('공개 뒤라도 정답 번호를 읽지 않았으면 null', () => {
    const noAnswer = questions.map(({ id, body, choices }) => ({ id, body, choices }))
    const rows = myAnswerRows(layout, noAnswer, responses, true)
    expect(rows?.map((r) => r.correctChoice)).toEqual([null, null])
    expect(rows?.map((r) => r.correct)).toEqual([null, null])
  })

  it('layout의 문항을 찾지 못하면 null', () => {
    expect(myAnswerRows(layout, [questions[0]], responses, false)).toBeNull()
  })

  it('이 응시에 없는 문항의 답과 1~4가 아닌 번호는 버림', () => {
    const rows = myAnswerRows(layout, questions, [{ question_id: 'qx', choice: 1 }, { question_id: 'q2', choice: 9 }], false)
    expect(rows?.map((r) => r.myChoice)).toEqual([null, null])
  })

  it('공개 전 행에 들어가는 고정 글에는 정답이나 맞고 틀림에 관한 낱말이 없음(2.6.7)', () => {
    expect(FORBIDDEN_BEFORE_REVEAL).toEqual(['정답', '오답', '맞음', '틀림', '✓'])
    for (const text of [MY_CHOICE_LABEL, NO_CHOICE]) {
      for (const word of FORBIDDEN_BEFORE_REVEAL) expect(text).not.toContain(word)
    }
  })
})

describe('attemptStatus(응시 목록의 상태)', () => {
  it('미제출, 제출, 지각 제출', () => {
    expect(attemptStatus({ submitted_at: null, is_late: null })).toBe('응시 중(미제출)')
    expect(attemptStatus({ submitted_at: '2026-12-15T00:03:00Z', is_late: false })).toBe('제출')
    expect(attemptStatus({ submitted_at: '2026-12-15T00:06:00Z', is_late: true })).toBe('지각 제출')
  })
})

describe('leaderboardRows(순위표의 행)', () => {
  const t0 = '2026-12-15T00:00:00.000Z'
  const names = new Map([
    ['p1', '응시자가'],
    ['p2', '응시자나'],
    ['p3', '응시자다'],
    ['p4', '응시자라'],
    ['p5', '응시자마'],
  ])

  it('제한 시간 안에 제출한 응시만 남김. 지각 제출과 미제출은 뺌', () => {
    const rows = leaderboardRows(
      [
        { player_id: 'p1', score: 3, started_at: t0, submitted_at: '2026-12-15T00:01:00.000Z', is_late: false },
        { player_id: 'p2', score: 0, started_at: t0, submitted_at: '2026-12-15T00:06:00.000Z', is_late: true },
        { player_id: 'p3', score: null, started_at: t0, submitted_at: null, is_late: null },
      ],
      names,
    )
    expect(rows.map((r) => r.name)).toEqual(['응시자가'])
  })

  it('한 행에는 순위, 이름, 점수, 걸린 시간만 있음(응시자 번호, 이메일 없음)', () => {
    const rows = leaderboardRows(
      [{ player_id: 'p1', score: 3, started_at: t0, submitted_at: '2026-12-15T00:01:00.000Z', is_late: false }],
      names,
    )
    expect(rows).toEqual([{ rank: 1, name: '응시자가', score: 3, elapsed: 60 }])
    expect(Object.keys(rows[0]).sort()).toEqual(['elapsed', 'name', 'rank', 'score'])
  })

  it('걸린 시간은 초 단위로 소수점 아래를 버림', () => {
    const rows = leaderboardRows(
      [{ player_id: 'p1', score: 3, started_at: t0, submitted_at: '2026-12-15T00:01:22.999Z', is_late: false }],
      names,
    )
    expect(rows[0].elapsed).toBe(82)
  })

  // 12/7 사례 7: DB 시각은 0.000001초(마이크로초)까지 있음. 0.001초 아래를 버리고 빼면 1초 많게 나올 수 있었음
  // 기대 값은 DB의 floor(extract(epoch from submitted_at - started_at))로 계산한 값(17, 59, 17)
  it('걸린 시간은 DB 시각의 마이크로초까지 빼고 나서 소수점 아래를 버림', () => {
    const cases: Array<[string, string, number]> = [
      ['2026-12-07T00:00:00.000900+00:00', '2026-12-07T00:00:18.000300+00:00', 17],
      ['2026-12-07T00:00:00.999900+00:00', '2026-12-07T00:01:00.999100+00:00', 59],
      ['2026-12-07T07:48:16.952903+00:00', '2026-12-07T07:48:34.637677+00:00', 17],
    ]
    for (const [started_at, submitted_at, expected] of cases) {
      const rows = leaderboardRows([{ player_id: 'p1', score: 1, started_at, submitted_at, is_late: false }], names)
      expect(rows[0].elapsed).toBe(expected)
    }
  })

  it('걸린 시간이 마이크로초까지 다르면 다른 순위(초 단위로 같을 때만 같은 순위)', () => {
    const rows = leaderboardRows(
      [
        { player_id: 'p1', score: 3, started_at: '2026-12-07T00:00:00.999900+00:00', submitted_at: '2026-12-07T00:01:00.999100+00:00', is_late: false },
        { player_id: 'p2', score: 3, started_at: '2026-12-07T00:00:00.000000+00:00', submitted_at: '2026-12-07T00:01:00.000000+00:00', is_late: false },
      ],
      names,
    )
    expect(rows.map((r) => [r.rank, r.name, r.elapsed])).toEqual([
      [1, '응시자가', 59],
      [2, '응시자나', 60],
    ])
  })

  it('점수 내림차순, 같으면 걸린 시간 오름차순. 초 단위로 같으면 같은 순위, 다음은 건너뜀(1, 1, 3, 4)', () => {
    const rows = leaderboardRows(
      [
        { player_id: 'p4', score: 2, started_at: t0, submitted_at: '2026-12-15T00:00:10.000Z', is_late: false },
        { player_id: 'p1', score: 4, started_at: t0, submitted_at: '2026-12-15T00:01:00.100Z', is_late: false },
        { player_id: 'p2', score: 4, started_at: t0, submitted_at: '2026-12-15T00:01:00.900Z', is_late: false },
        { player_id: 'p3', score: 4, started_at: t0, submitted_at: '2026-12-15T00:01:01.000Z', is_late: false },
      ],
      names,
    )
    expect(rows.map((r) => [r.rank, r.name, r.score, r.elapsed])).toEqual([
      [1, '응시자가', 4, 60],
      [1, '응시자나', 4, 60],
      [3, '응시자다', 4, 61],
      [4, '응시자라', 2, 10],
    ])
  })

  it('이름을 찾지 못한 응시자는 「(이름 없음)」', () => {
    const rows = leaderboardRows(
      [{ player_id: 'p9', score: 1, started_at: t0, submitted_at: '2026-12-15T00:00:30.000Z', is_late: false }],
      names,
    )
    expect(rows[0].name).toBe('(이름 없음)')
  })
})
