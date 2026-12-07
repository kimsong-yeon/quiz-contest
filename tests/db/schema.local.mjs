// db/schema.sql을 메모리 Postgres(PGlite)에 적용하고 트리거·함수·권한을 시험함(Supabase에 적용하기 전 로컬 확인용)
// 사용: npm run test:db  (실제 Supabase와 같지는 않음. Supabase에서의 확인은 PLAN Task 4 Step 3~4)
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

const schema = readFileSync(process.argv[2], 'utf8')
const db = new PGlite()
let pass = 0
let fail = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function ok(name, sql, params) {
  try {
    const r = params === undefined ? (await db.exec(sql)).at(-1) : await db.query(sql, params)
    pass++
    console.log(`PASS 성공해야 함: ${name}`)
    return r
  } catch (e) {
    fail++
    console.log(`FAIL 성공해야 함: ${name} → ${e.message}`)
  }
}
async function err(name, sql, params, expect = '') {
  try {
    params === undefined ? await db.exec(sql) : await db.query(sql, params)
    fail++
    console.log(`FAIL 막혀야 함(통과됨): ${name}`)
  } catch (e) {
    await db.exec("reset role").catch(() => {})
    if (expect && !e.message.includes(expect)) {
      fail++
      console.log(`FAIL 막혀야 함(다른 오류): ${name} → ${e.message}`)
    } else {
      pass++
      console.log(`PASS 막힘: ${name} → ${e.message}`)
    }
  }
}
async function val(sql, params) {
  const r = await db.query(sql, params)
  return r.rows[0] ? Object.values(r.rows[0])[0] : undefined
}
function check(name, actual, expected) {
  const good = JSON.stringify(actual) === JSON.stringify(expected)
  good ? pass++ : fail++
  console.log(`${good ? 'PASS' : 'FAIL'} 값: ${name} → ${JSON.stringify(actual)} (기대 ${JSON.stringify(expected)})`)
}

// Supabase와 비슷한 바탕: 역할 3개와 auth.users
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  create schema auth; create table auth.users (id uuid primary key);
`)
// 12/7 Task 12 Step 2부터 db/schema.sql은 운영 DB에서 내보낸 판임. 빈 DB에 한 번 적용하는 글이라 두 번째 적용은 하지 않음
//   (손으로 쓴 옛 판은 다시 실행해도 되게 써서 2번 적용했음. 내보낸 판을 2번 적용하면 「relation "qz_profiles" already exists」로 멈춤)
await db.exec(schema)
console.log('schema.sql 적용(빈 DB에 한 번): 성공')

const U = {
  s1: '00000000-0000-0000-0000-00000000000a',
  s2: '00000000-0000-0000-0000-00000000000b',
  p1: '00000000-0000-0000-0000-000000000001',
  p2: '00000000-0000-0000-0000-000000000002',
}
for (const id of Object.values(U)) await db.query('insert into auth.users values ($1)', [id])
await ok('프로필 4개', `insert into qz_profiles (user_id, display_name, role) values
  ($1,'출제자1','setter'), ($2,'출제자2','setter'), ($3,'응시자1','player'), ($4,'응시자2','player')`,
  [U.s1, U.s2, U.p1, U.p2])

console.log('\n== T1 역할 ==')
await err('역할 바꾸기', `update qz_profiles set role='setter' where user_id=$1`, [U.p1], '역할')
await err('프로필 지우기', `delete from qz_profiles where user_id=$1`, [U.p1], '지울 수 없음')
await ok('표시 이름 바꾸기는 됨', `update qz_profiles set display_name='응시자1' where user_id=$1`, [U.p1])
await err('잘못된 역할 값', `insert into auth.users values ('00000000-0000-0000-0000-0000000000ff');
  insert into qz_profiles values ('00000000-0000-0000-0000-0000000000ff','x','admin')`)

console.log('\n== T2 대회 추가, 길이 제약 ==')
await err('응시자가 개최', `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'t',now()+interval '1 hour',now()+interval '2 hour')`, [U.p1], '출제자만')
await err('지난 시작 시각', `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'t',now()-interval '1 minute',now()+interval '1 hour')`, [U.s1], '지금 이후')
await err('5분짜리 대회', `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'t',now()+interval '1 hour',now()+interval '65 minute')`, [U.s1], 'duration')
await err('24시간 1초 대회', `insert into qz_contests (setter_id,title,starts_at,ends_at) values ($1,'t',now()+interval '1 hour',now()+interval '25 hour 1 second')`, [U.s1], 'duration')
const SRC = '한강은 서해로 흐른다.\n서울에는 다리가 많다.'
const future = await ok('1시간 뒤 시작 대회(F)', `insert into qz_contests (setter_id,title,starts_at,ends_at,source_text) values ($1,'미래',now()+interval '1 hour',now()+interval '2 hour',$2) returning id`, [U.s1, SRC])
const F = future.rows[0].id

console.log('\n== T4·T8 문항(시작 전) ==')
const q = (contest, body, choices, evidence, extra = '') =>
  db.query(`insert into qz_questions (contest_id,body,choices,correct_choice,evidence,evidence_source${extra ? ',criterion' : ''})
    values ($1,$2,$3,1,$4,'시험 자료'${extra ? ',$5' : ''}) returning id`, extra ? [contest, body, choices, evidence, extra] : [contest, body, choices, evidence])
await err('승인한 채로 넣기', `insert into qz_questions (contest_id,body,choices,correct_choice,approved) values ($1,'b','{a,b,c,d}',1,true)`, [F], '초안')
await err('선택지 3개', `insert into qz_questions (contest_id,body,choices,correct_choice) values ($1,'b','{a,b,c}',1)`, [F])
await err('정답 5', `insert into qz_questions (contest_id,body,choices,correct_choice) values ($1,'b','{a,b,c,d}',5)`, [F])
const bad1 = (await q(F, '바다는?', ['a', 'b', 'c', 'd'], '자료에 없는 문장')).rows[0].id
await err('근거가 자료에 없음 → 승인', `update qz_questions set approved=true where id=$1`, [bad1], '자료에 없음')
const bad2 = (await q(F, '가장 긴 강은?', ['a', 'b', 'c', 'd'], '한강은 서해로 흐른다.')).rows[0].id
await err('최상급인데 기준 없음 → 승인', `update qz_questions set approved=true where id=$1`, [bad2], '판단 기준')
const bad3 = (await q(F, '바다는?', ['a', 'b', ' a', 'd'], '한강은 서해로 흐른다.')).rows[0].id
await err('같은 선택지 → 승인', `update qz_questions set approved=true where id=$1`, [bad3], '선택지')
const bad4 = (await db.query(`insert into qz_questions (contest_id,body,choices,correct_choice,evidence) values ($1,'바다는?','{a,b,c,d}',1,'한강은 서해로 흐른다.') returning id`, [F])).rows[0].id
await err('출처 없음 → 승인', `update qz_questions set approved=true where id=$1`, [bad4], '출처')
const good1 = (await q(F, '가장 긴 강은?', ['a', 'b', 'c', 'd'], '  한강은 서해로 흐른다.\r\n', '길이, 2024년 기준')).rows[0].id
await ok('조건을 모두 지킨 초안 승인(CRLF·앞뒤 공백 무시)', `update qz_questions set approved=true where id=$1`, [good1])
await ok('시작 전에는 대회 제목 고치기 됨', `update qz_contests set title='미래2' where id=$1`, [F])
await err('시작 시각을 과거로 옮기기', `update qz_contests set starts_at=now()-interval '1 minute' where id=$1`, [F], '지금 이후')
await err('개최자 바꾸기', `update qz_contests set setter_id=$2 where id=$1`, [F, U.s2], '개최자')
await err('시작 전 대회 응시', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,'[]')`, [F, U.p1], '진행 중')

console.log('\n== 시작한 대회 준비: 2초 뒤 시작, 승인 5개(A), 승인 4개(B) ==')
const mk = async (title, n) => {
  const c = (await db.query(`insert into qz_contests (setter_id,title,starts_at,ends_at,source_text) values ($1,$2,now()+interval '2 second',now()+interval '10 minute',$3) returning id`, [U.s1, title, SRC])).rows[0].id
  const ids = []
  for (let i = 0; i < n; i++) {
    const id = (await q(c, `문항${i}`, [`가${i}`, `나${i}`, `다${i}`, `라${i}`], '서울에는 다리가 많다.')).rows[0].id
    await db.query('update qz_questions set approved=true where id=$1', [id])
    ids.push(id)
  }
  return { c, ids }
}
const A = await mk('A', 5)
const B = await mk('B', 4)
const draftA = (await q(A.c, '초안', ['w', 'x', 'y', 'z'], '서울에는 다리가 많다.')).rows[0].id
await sleep(2500)

console.log('\n== T3·T4 시작 뒤 잠금 ==')
await err('시작한 대회 제목 고치기', `update qz_contests set title='x' where id=$1`, [A.c], '시작한 대회')
await err('시작한 대회 지우기', `delete from qz_contests where id=$1`, [A.c], '시작한 대회')
await err('시작한 대회에 문항 넣기', `insert into qz_questions (contest_id,body,choices,correct_choice) values ($1,'b','{a,b,c,d}',1)`, [A.c], '시작한 대회')
await err('시작한 대회 문항 승인', `update qz_questions set approved=true where id=$1`, [draftA], '시작한 대회')
await err('시작한 대회 승인 취소', `update qz_questions set approved=false where id=$1`, [A.ids[0]], '시작한 대회')
await err('시작한 대회 정답 고치기', `update qz_questions set correct_choice=2 where id=$1`, [A.ids[0]], '시작한 대회')
await err('시작한 대회 문항 지우기', `delete from qz_questions where id=$1`, [A.ids[0]], '시작한 대회')

console.log('\n== T5 응시 시작 ==')
const layoutOf = (ids) => JSON.stringify(ids.map((id) => ({ questionId: id, choiceOrder: [2, 4, 1, 3] })))
await err('출제자가 응시', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,$3)`, [A.c, U.s1, layoutOf(A.ids)], '응시자만')
await err('승인 4개 대회 응시', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,$3)`, [B.c, U.p1, layoutOf(B.ids)], '5개 이상')
await err('배치에 문항이 빠짐', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,$3)`, [A.c, U.p1, layoutOf(A.ids.slice(0, 4))], '배치')
await err('배치에 초안이 섞임', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,$3)`, [A.c, U.p1, layoutOf([...A.ids.slice(0, 4), draftA])], '배치')
await err('배치의 선택지 순서가 틀림', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,$3)`, [A.c, U.p1, JSON.stringify(A.ids.map((id) => ({ questionId: id, choiceOrder: [1, 1, 2, 3] })))], '배치')
const att = await ok('응시자1 응시 시작(started_at을 과거로 보내 봄)', `insert into qz_attempts (contest_id,player_id,layout,started_at,score) values ($1,$2,$3,now()-interval '1 hour',99) returning id, started_at = now() as is_now, score`, [A.c, U.p1, layoutOf(A.ids)])
const AT = att.rows[0].id
check('started_at이 DB 시각으로 덮였는가', att.rows[0].is_now, true)
check('score가 비워졌는가', att.rows[0].score, null)
await err('같은 대회 두 번째 응시', `insert into qz_attempts (contest_id,player_id,layout) values ($1,$2,$3)`, [A.c, U.p1, layoutOf(A.ids)], 'qz_attempts_once')

console.log('\n== T6·T7 응시 중 ==')
check('이탈 기록 1', await val('select qz_increment_leave($1,$2)', [AT, U.p1]), 1)
check('이탈 기록 2', await val('select qz_increment_leave($1,$2)', [AT, U.p1]), 2)
await err('남의 응시 이탈 기록', 'select qz_increment_leave($1,$2)', [AT, U.p2], '기록할 수 있는')
await err('이탈 횟수 줄이기', 'update qz_attempts set leave_count=0 where id=$1', [AT], '줄일 수 없음')
await err('점수를 직접 넣기', `update qz_attempts set submitted_at=now(), score=5, is_late=false where id=$1`, [AT], '제출 함수')
await err('시작 시각 고치기', `update qz_attempts set started_at=now()+interval '1 hour' where id=$1`, [AT], '기본 정보')
await err('배치 고치기', `update qz_attempts set layout='[]' where id=$1`, [AT], '기본 정보')
await err('응시 지우기', 'delete from qz_attempts where id=$1', [AT], '지울 수 없음')
await err('배치에 없는 문항에 답', 'insert into qz_responses values ($1,$2,1)', [AT, draftA], '이 응시의 문항이 아님')
await ok('답 고르기(제출 전)', 'insert into qz_responses values ($1,$2,3)', [AT, A.ids[0]])
await ok('답 바꾸기(제출 전)', 'update qz_responses set choice=1 where attempt_id=$1 and question_id=$2', [AT, A.ids[0]])

console.log('\n== 제출 함수 ==')
const answers = JSON.stringify([
  { question_id: A.ids[0], choice: 1 }, // 정답(correct_choice=1)
  { question_id: A.ids[1], choice: 1 }, // 정답
  { question_id: A.ids[2], choice: 2 }, // 오답
  { question_id: A.ids[2], choice: 1 }, // 같은 문항 두 번
  { question_id: draftA, choice: 1 }, // 배치에 없는 문항 → 무시
  { question_id: 'x', choice: 1 }, // 잘못된 번호 → 무시
  { question_id: A.ids[3], choice: 9 }, // 범위 밖 → 무시
])
await err('남의 응시 제출', 'select * from qz_submit_attempt($1,$2,$3)', [AT, U.p2, answers], '찾을 수 없음')
const sub = await ok('응시자1 제출', 'select * from qz_submit_attempt($1,$2,$3)', [AT, U.p1, answers])
check('점수와 지각', sub?.rows[0], { score: (await val(`select count(*)::int from qz_responses r join qz_questions q on q.id=r.question_id where r.attempt_id=$1 and r.choice=q.correct_choice`, [AT])), is_late: false })
check('저장된 답안 수(배치 밖·범위 밖 제외)', await val('select count(*)::int from qz_responses where attempt_id=$1', [AT]), 3)
await err('두 번째 제출', 'select * from qz_submit_attempt($1,$2,$3)', [AT, U.p1, answers], '이미 제출')
await err('제출 뒤 점수 고치기', 'update qz_attempts set score=5 where id=$1', [AT], '제출한 응시')
await err('제출 뒤 답 고치기', 'update qz_responses set choice=2 where attempt_id=$1', [AT], '제출한 답안')
await err('제출 뒤 답 넣기', 'insert into qz_responses values ($1,$2,1)', [AT, A.ids[4]], '제출한 답안')
await err('제출 뒤 답 지우기', 'delete from qz_responses where attempt_id=$1', [AT], '제출한 답안')
await err('제출 뒤 이탈 기록', 'select qz_increment_leave($1,$2)', [AT, U.p1], '기록할 수 있는')
await err('qz.submitting을 켜고 점수 고치기', `select set_config('qz.submitting','on',false); update qz_attempts set score=5 where id='${AT}'`, undefined, '제출한 응시')
await db.query(`select set_config('qz.submitting','off',false)`)

console.log('\n== 권한(anon, authenticated, service_role) ==')
for (const role of ['anon', 'authenticated']) {
  for (const t of ['qz_profiles', 'qz_contests', 'qz_questions', 'qz_attempts', 'qz_responses']) {
    await err(`${role} ${t} 읽기`, `set role ${role}; select * from ${t} limit 1`, undefined, 'permission denied')
    await db.exec('reset role')
  }
  await err(`${role} 대회 넣기`, `set role ${role}; insert into qz_contests (setter_id,title,starts_at,ends_at) values ('${U.s1}','t',now()+interval '1 hour',now()+interval '2 hour')`, undefined, 'permission denied')
  await db.exec('reset role')
  await err(`${role} qz_submit_attempt 부르기`, `set role ${role}; select * from qz_submit_attempt('${AT}','${U.p1}','[]')`, undefined, 'permission denied')
  await db.exec('reset role')
  await err(`${role} qz_increment_leave 부르기`, `set role ${role}; select qz_increment_leave('${AT}','${U.p1}')`, undefined, 'permission denied')
  await db.exec('reset role')
  await err(`${role} qz_norm 부르기`, `set role ${role}; select qz_norm('a')`, undefined, 'permission denied')
  await db.exec('reset role')
}
await ok('service_role 대회 읽기', `set role service_role; select count(*) from qz_contests`)
await db.exec('reset role')
await ok('service_role 문항 승인(트리거의 qz_norm 호출 포함)', `set role service_role; insert into qz_questions (contest_id,body,choices,correct_choice,evidence,evidence_source) values ('${F}','바다는2?','{a,b,c,d}',1,'한강은 서해로 흐른다.','시험') returning id`)
await db.exec('reset role')
await ok('service_role 승인', `set role service_role; update qz_questions set approved=true where contest_id='${F}' and body='바다는2?'`)
await db.exec('reset role')
await err('service_role truncate', `set role service_role; truncate qz_responses`, undefined, 'permission denied')
await db.exec('reset role')
await ok('service_role 제출 함수 부르기(남의 응시라 qz 오류가 나야 정상 → 오류 문구 확인)', `set role service_role; select 1`)
await err('service_role로 제출 함수 실행 권한 있음(qz 오류까지 감)', `set role service_role; select * from qz_submit_attempt('${AT}','${U.p2}','[]')`, undefined, 'qz: 응시를 찾을 수 없음')
await db.exec('reset role')

console.log('\n== 정책 ==')
check('qz_ 테이블의 RLS 정책 수', await val(`select count(*)::int from pg_policies where tablename like 'qz\\_%'`), 0)
check('RLS가 켜진 qz_ 테이블 수', await val(`select count(*)::int from pg_class where relname like 'qz\\_%' and relkind='r' and relrowsecurity`), 5)
check('public 스키마의 뷰 수', await val(`select count(*)::int from pg_views where schemaname='public'`), 0)

console.log(`\n결과: 통과 ${pass}, 실패 ${fail}`)
process.exit(fail === 0 ? 0 : 1)
