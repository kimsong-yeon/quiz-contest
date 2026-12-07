// Task 11 Step 5: publishable 키만(anon), 응시자1 로그인 토큰(authenticated)으로 qz_ 테이블과 함수를 직접 부름
// - 키는 .env.local에서 읽고 출력하지 않음
// - 토큰은 Playwright가 127.0.0.1의 이 창구로 넘김. 출력하지 않음
// - 쓰기는 없는 번호(00000000-…) 행만 고름
import http from 'node:http'

const repo = 'C:/Users/user/quiz-contest'
process.loadEnvFile(`${repo}/.env.local`)
const base = process.env.NEXT_PUBLIC_SUPABASE_URL
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
if (!base || !pub) {
  console.log('환경 변수를 찾지 못함')
  process.exit(1)
}
const label = process.argv[2] ?? '(이름 없음)'
const PORT = 47123
const zero = '00000000-0000-0000-0000-000000000000'
const reqs = [
  ['GET', 'qz_profiles?select=*&limit=1'],
  ['GET', 'qz_contests?select=*&limit=1'],
  ['GET', 'qz_questions?select=*&limit=1'],
  ['GET', 'qz_attempts?select=*&limit=1'],
  ['GET', 'qz_responses?select=*&limit=1'],
  ['GET', 'qz_questions?select=correct_choice&limit=1'],
  ['POST', 'qz_contests', { id: zero, setter_id: zero, title: '공격 시험', starts_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-20T00:10:00Z' }],
  ['PATCH', `qz_profiles?user_id=eq.${zero}`, { role: 'setter' }],
  ['PATCH', `qz_attempts?id=eq.${zero}`, { score: 5 }],
  ['DELETE', `qz_responses?attempt_id=eq.${zero}`],
  ['POST', 'rpc/qz_submit_attempt', { p_attempt_id: zero, p_player_id: zero, p_answers: [] }],
  ['POST', 'rpc/qz_increment_leave', { p_attempt_id: zero, p_player_id: zero }],
  ['POST', 'rpc/qz_norm', { p: 'x' }],
]

async function run(name, headers) {
  console.log(`== ${name}`)
  let all = true
  for (const [method, path, body] of reqs) {
    const r = await fetch(`${base}/rest/v1/${path}`, {
      method,
      headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await r.text()
    let code
    try { code = JSON.parse(text).code ?? '(code 없음)' } catch { code = text ? '(JSON 아님)' : '(본문 없음)' }
    if (code !== '42501') all = false
    const shown = path.includes('correct_choice') ? 'qz_questions?select=correct_choice' : path.split('?')[0]
    console.log(`${method} ${shown} → HTTP ${r.status} ${code}`)
  }
  console.log(`모두 42501: ${all ? '예' : '아니오'}`)
}

const server = http.createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/token') { res.writeHead(404).end(); return }
  let token = ''
  req.on('data', (c) => { token += c })
  req.on('end', async () => {
    res.writeHead(200).end('받음')
    server.close()
    clearTimeout(timer)
    console.log(`시험 묶음: ${label}`)
    console.log(`시작: ${new Date().toISOString()}`)
    await run('publishable 키만(anon)', { apikey: pub })
    await run('응시자1 로그인 토큰(authenticated)', { apikey: pub, Authorization: `Bearer ${token.trim()}` })
    console.log(`끝: ${new Date().toISOString()}`)
  })
})
const timer = setTimeout(() => { console.log('토큰을 받지 못하고 3분이 지남'); server.close(); process.exit(1) }, 180_000)
server.listen(PORT, '127.0.0.1', () => console.log(`127.0.0.1:${PORT}에서 토큰을 기다림`))
