-- PLAN Task 4 Step 4 트리거 시험 ① 준비(Supabase SQL Editor, 역할 postgres)
-- 90초 뒤 시작하는 시험용 대회 1개와 승인한 문항 5개를 넣음. 이 변경은 남음(커밋됨)
-- 시작한 대회를 시험하려면 실제로 시간이 지나야 함(한 트랜잭션 안에서는 now()가 그대로라 시작하지 않음)
-- 출제자는 채점용 출제자1. 시험이 끝나면 ③ 3-cleanup.sql로 지움
do $$
declare
  v_setter  uuid;
  v_contest uuid;
  v_q       uuid;
  i         int;
begin
  select user_id into strict v_setter
  from public.qz_profiles where display_name = '출제자1' and role = 'setter';

  if exists (select 1 from public.qz_contests where title = 'Task4 트리거 시험(지울 것)') then
    raise exception '시험용 대회가 이미 있음. ③을 먼저 실행함';
  end if;

  insert into public.qz_contests (setter_id, title, starts_at, ends_at, source_text)
  values (v_setter, 'Task4 트리거 시험(지울 것)',
          now() + interval '90 seconds', now() + interval '90 seconds' + interval '10 minutes',
          '서울에는 다리가 많다.')
  returning id into v_contest;

  -- 초안으로 넣고 승인함(T4는 승인한 채로 넣는 것을 막고, T8은 승인 조건을 검사함)
  for i in 1..5 loop
    insert into public.qz_questions (contest_id, body, choices, correct_choice, evidence, evidence_source)
    values (v_contest, '시험 문항 ' || i, array['가' || i, '나' || i, '다' || i, '라' || i], 1,
            '서울에는 다리가 많다.', '시험 자료')
    returning id into v_q;
    update public.qz_questions set approved = true where id = v_q;
  end loop;
end $$;

select c.title, c.starts_at, c.ends_at, now() as db_now,
       (select count(*) from public.qz_questions q where q.contest_id = c.id and q.approved) as approved
from public.qz_contests c
where c.title = 'Task4 트리거 시험(지울 것)';
