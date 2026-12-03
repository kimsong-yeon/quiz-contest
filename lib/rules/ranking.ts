// 순위표 순위(공고 2.2절 6번, 2.3절 4번)
// 점수 내림차순, 같으면 걸린 시간 오름차순. 점수와 시간이 모두 같으면 같은 순위, 다음 순위는 건너뜀(1, 1, 3)

export type RankInput = { name: string; score: number; elapsed: number }

export function rankRows<T extends RankInput>(rows: T[]): Array<T & { rank: number }> {
  const sorted = [...rows].sort((a, b) => b.score - a.score || a.elapsed - b.elapsed)
  const out: Array<T & { rank: number }> = []
  sorted.forEach((row, i) => {
    const prev = out[i - 1]
    const tied = prev !== undefined && prev.score === row.score && prev.elapsed === row.elapsed
    out.push({ ...row, rank: tied ? prev.rank : i + 1 })
  })
  return out
}
