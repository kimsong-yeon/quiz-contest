// 순위표 순위(공고 2.2절 6번, 2.3절 4번)
// 점수 내림차순, 같으면 걸린 시간 오름차순. 점수와 시간이 모두 같으면 같은 순위, 다음 순위는 건너뜀(1, 1, 3)
import { elapsedSeconds } from './time'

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

// DB에서 읽은 응시(순위표를 만들 때 서버가 읽는 열)
export type FinishedAttempt = {
  player_id: string
  score: number | null
  started_at: string
  submitted_at: string | null
  is_late: boolean | null
}

// 순위표 한 행. 이 4개만 화면에 보냄(2.3절 4번: 순위, 이름, 점수, 걸린 시간. 응시자 번호와 이메일은 보내지 않음)
export type LeaderboardRow = { rank: number; name: string; score: number; elapsed: number }

// 제한 시간 안에 제출한 응시만 남기고(지각 제출과 미제출은 뺌) 순위를 매김
// 지각인지는 DB 함수 qz_submit_attempt가 정한 is_late를 그대로 씀. names는 응시자 번호 → 표시 이름
export function leaderboardRows(attempts: FinishedAttempt[], names: Map<string, string>): LeaderboardRow[] {
  const onTime = attempts.flatMap((a) =>
    a.submitted_at !== null && a.is_late === false && a.score !== null
      ? [
          {
            name: names.get(a.player_id) ?? '(이름 없음)',
            score: a.score,
            elapsed: elapsedSeconds(new Date(a.started_at), new Date(a.submitted_at)),
          },
        ]
      : [],
  )
  return rankRows(onTime).map((r) => ({ rank: r.rank, name: r.name, score: r.score, elapsed: r.elapsed }))
}
