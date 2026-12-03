// 응시자마다 문항 순서와 선택지 순서를 섞음(공고 2.2절 7번)
// choiceOrder[i]는 화면 i+1번 자리에 보이는 선택지의 섞기 전 번호(1~4)
import { randomInt } from 'node:crypto'

export type Layout = Array<{ questionId: string; choiceOrder: number[] }>

// 0 이상 n 미만의 정수를 돌려주는 난수 함수
type RandInt = (n: number) => number

function shuffle<T>(items: T[], randInt: RandInt): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function makeLayout(questionIds: string[], randInt: RandInt = randomInt): Layout {
  return shuffle(questionIds, randInt).map((questionId) => ({
    questionId,
    choiceOrder: shuffle([1, 2, 3, 4], randInt),
  }))
}

// 브라우저가 보낸 화면 자리 번호(1~4)를 섞기 전 번호로 바꿈. 맞지 않으면 null
export function toOriginalChoice(layout: Layout, questionId: string, position: number): number | null {
  if (!Number.isInteger(position) || position < 1 || position > 4) return null
  const item = layout.find((x) => x.questionId === questionId)
  return item?.choiceOrder[position - 1] ?? null
}
