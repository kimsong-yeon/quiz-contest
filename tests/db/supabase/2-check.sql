-- PLAN Task 4 Step 4 트리거 시험 ② 확인(Supabase SQL Editor, 역할 postgres)
-- ①의 시험용 대회가 시작한 뒤(starts_at이 지난 뒤) 실행함
-- 응시자1이 응시를 시작하고 제출한 뒤, 규칙을 어기는 요청 14개를 보냄. 모두 오류(막힘)여야 함
-- 이 실행에서 바뀐 것(응시, 답안, 시험 요청)은 끝에서 모두 되돌림(rollback). DB에 남지 않음
--   - 시험 요청이 오류 없이 지나가면 「통과됨(문제)」로 적고, 그 변경도 바로 되돌림
-- postgres 역할은 RLS를 거치지 않지만 트리거는 그대로 적용됨(설계 5장). 그래서 트리거 시험에 씀
drop table if exists pg_temp.qz_test_log;
create temp table qz_test_log (n int, test text, expect text, result text);

do $$
declare
  v_log     jsonb := '[]';
  v_setter  uuid;
  v_player  uuid;
  v_contest uuid;
  v_attempt uuid;
  v_layout  jsonb;
  v_answers jsonb;
  v_score   int;
  v_late    boolean;
  r         record;
begin
  select user_id into strict v_setter
  from public.qz_profiles where display_name = '출제자1' and role = 'setter';
  select user_id into strict v_player
  from public.qz_profiles where display_name = '응시자1' and role = 'player';
  select id into strict v_contest
  from public.qz_contests where title = 'Task4 트리거 시험(지울 것)';

  begin  -- 이 블록 안의 변경은 끝에서 모두 되돌림
    -- 준비 1: 응시자1이 응시를 시작함(성공해야 함)
    select jsonb_agg(jsonb_build_object('questionId', q.id, 'choiceOrder', jsonb_build_array(2, 4, 1, 3)) order by q.body)
      into v_layout
    from public.qz_questions q where q.contest_id = v_contest and q.approved;
    insert into public.qz_attempts (contest_id, player_id, layout)
    values (v_contest, v_player, v_layout)
    returning id into v_attempt;
    v_log := v_log || jsonb_build_object('n', 0, 'test', '준비: 응시자1 응시 시작', 'expect', '성공', 'result', '성공');

    -- 준비 2: 5문항 모두 1번으로 답해 제출함(정답이 모두 1번이므로 5점, 지각 아님이어야 함)
    select jsonb_agg(jsonb_build_object('question_id', q.id, 'choice', 1))
      into v_answers
    from public.qz_questions q where q.contest_id = v_contest and q.approved;
    select s.score, s.is_late into v_score, v_late
    from public.qz_submit_attempt(v_attempt, v_player, v_answers) as s;
    v_log := v_log || jsonb_build_object('n', 0, 'test', '준비: 응시자1 제출', 'expect', '성공(5점, 지각 아니오)',
                                         'result', format('성공(%s점, 지각 %s)', v_score, case when v_late then '예' else '아니오' end));

    -- 시험: 규칙을 어기는 요청. 기대 문구가 오류에 들어 있으면 「막힘」
    for r in
      select * from (values
        (1, '지난 시작 시각으로 대회 넣기(T2)',
            format('insert into public.qz_contests (setter_id, title, starts_at, ends_at) values (%L, %L, now() - interval ''1 minute'', now() + interval ''1 hour'')', v_setter, '시험'),
            '시작 시각은 지금 이후'),
        (2, '응시자가 대회 넣기(T2)',
            format('insert into public.qz_contests (setter_id, title, starts_at, ends_at) values (%L, %L, now() + interval ''1 hour'', now() + interval ''2 hour'')', v_player, '시험'),
            '출제자만'),
        (3, '역할 바꾸기(T1)',
            format('update public.qz_profiles set role = %L where user_id = %L', 'setter', v_player),
            '역할은 바꿀 수 없음'),
        (4, '프로필 지우기(T1)',
            format('delete from public.qz_profiles where user_id = %L', v_player),
            '지울 수 없음'),
        (5, '시작한 대회 제목 고치기(T3)',
            format('update public.qz_contests set title = %L where id = %L', '고침', v_contest),
            '시작한 대회는 바꿀 수 없음'),
        (6, '시작한 대회 지우기(T3)',
            format('delete from public.qz_contests where id = %L', v_contest),
            '시작한 대회는 바꿀 수 없음'),
        (7, '시작한 대회에 문항 넣기(T4)',
            format('insert into public.qz_questions (contest_id, body, choices, correct_choice) values (%L, %L, %L, 1)', v_contest, '추가 문항', '{a,b,c,d}'),
            '시작한 대회의 문항은'),
        (8, '시작한 대회의 정답 고치기(T4)',
            format('update public.qz_questions set correct_choice = 2 where contest_id = %L', v_contest),
            '시작한 대회의 문항은'),
        (9, '출제자가 응시 시작(T5)',
            format('insert into public.qz_attempts (contest_id, player_id, layout) values (%L, %L, %L)', v_contest, v_setter, v_layout),
            '응시자만'),
        (10, '같은 대회 두 번째 응시(제약)',
            format('insert into public.qz_attempts (contest_id, player_id, layout) values (%L, %L, %L)', v_contest, v_player, v_layout),
            'qz_attempts_once'),
        (11, '제출한 응시의 점수 고치기(T6)',
            format('update public.qz_attempts set score = 99 where id = %L', v_attempt),
            '제출한 응시는 바꿀 수 없음'),
        (12, '응시 지우기(T6)',
            format('delete from public.qz_attempts where id = %L', v_attempt),
            '응시는 지울 수 없음'),
        (13, '제출한 답안 고치기(T7)',
            format('update public.qz_responses set choice = 2 where attempt_id = %L', v_attempt),
            '제출한 답안은 바꿀 수 없음'),
        (14, '두 번째 제출(제출 함수)',
            format('select * from public.qz_submit_attempt(%L, %L, %L)', v_attempt, v_player, '[]'),
            '이미 제출함')
      ) as t(n, test, sql, expect)
    loop
      begin
        execute r.sql;
        raise exception 'qz_test_not_blocked';
      exception when others then
        v_log := v_log || jsonb_build_object(
          'n', r.n, 'test', r.test, 'expect', r.expect,
          'result', case
            when sqlerrm = 'qz_test_not_blocked' then '통과됨(문제)'
            when position(r.expect in sqlerrm) > 0 then '막힘: ' || sqlerrm
            else '다른 오류: ' || sqlerrm
          end);
      end;
    end loop;

    raise exception 'qz_test_rollback';  -- 이 블록의 변경을 모두 되돌림
  exception when others then
    if sqlerrm <> 'qz_test_rollback' then
      v_log := v_log || jsonb_build_object('n', 0, 'test', '준비 실패', 'expect', '', 'result', sqlerrm);
    end if;
  end;

  insert into qz_test_log
  select * from jsonb_to_recordset(v_log) as x(n int, test text, expect text, result text);
end $$;

select n, test, expect, result from qz_test_log order by n, test;
