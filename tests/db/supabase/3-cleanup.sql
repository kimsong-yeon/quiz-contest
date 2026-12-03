-- PLAN Task 4 Step 4 트리거 시험 ③ 정리(Supabase SQL Editor, 역할 postgres)
-- ①에서 넣은 시험용 대회와 문항을 지움. ②의 변경은 이미 되돌려져 남아 있지 않음
-- 시작한 대회는 T3·T4가 지우지 못하게 막으므로, 한 트랜잭션 안에서 두 트리거를 잠시 끄고 지운 뒤 다시 켬
--   - 트리거를 끄는 것은 테이블 주인(postgres)만 할 수 있음. 서버가 쓰는 service_role은 주인이 아니라 할 수 없음
--   - 트리거를 끄면 이 테이블에 잠금이 걸려 다른 연결은 끝날 때까지 쓰지 못함. 꺼진 상태는 커밋 전에는 밖에서 보이지 않음
begin;
alter table public.qz_contests  disable trigger qz_t3_contests_lock;
alter table public.qz_questions disable trigger qz_t4_questions_lock;
delete from public.qz_questions
where contest_id in (select id from public.qz_contests where title = 'Task4 트리거 시험(지울 것)');
delete from public.qz_contests where title = 'Task4 트리거 시험(지울 것)';
alter table public.qz_questions enable trigger qz_t4_questions_lock;
alter table public.qz_contests  enable trigger qz_t3_contests_lock;
commit;

-- 확인: 행 수와 트리거 상태(tgenabled가 O면 켜져 있음)
select (select count(*) from public.qz_contests)  as contests,
       (select count(*) from public.qz_questions) as questions,
       (select count(*) from public.qz_attempts)  as attempts,
       (select count(*) from public.qz_responses) as responses,
       (select string_agg(tgname::text || '=' || tgenabled::text, ', ' order by tgname)
          from pg_trigger where tgname like 'qz\_t%') as triggers;
