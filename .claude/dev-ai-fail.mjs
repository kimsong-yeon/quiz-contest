// Task 8 Step 3(AI 실패 확인)용 개발 서버(launch.json의 dev-ai-fail). .env.local은 고치지 않음
// dev-ai-fail.env의 틀린 키를 이 프로세스에 먼저 넣고 next dev를 켬. Next.js는 이미 있는 환경 변수를 .env.local로 덮어쓰지 않음
// 틀린 키가 들어가지 않았으면 서버를 켜지 않음(진짜 키로 AI가 성공해 초안이 생기는 일을 막음)
import { spawn } from 'node:child_process'

process.loadEnvFile('.claude/dev-ai-fail.env')
if (process.env.OPENROUTER_API_KEY !== 'wrong-key-for-failure-test') {
  console.error('틀린 AI 키가 들어가지 않아 서버를 켜지 않음')
  process.exit(1)
}
console.log('틀린 AI 키를 넣고 개발 서버를 켬(포트 3100)')

const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', '3100'], {
  stdio: 'inherit',
  env: process.env,
})
child.on('exit', (code) => process.exit(code ?? 0))
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal))
