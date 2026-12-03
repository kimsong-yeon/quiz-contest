-- 퀴즈 대회 DB 정의(공고 2.7.2~2.7.3, 설계 docs/DESIGN.md 4~5장)
--
-- 접근 방식(설계 1.2항)
--   - 브라우저는 DB에 직접 오지 않음. Next.js 서버만 secret 키(service_role)로 읽고 씀
--   - qz_ 테이블은 RLS를 켜고 정책을 두지 않음. anon, authenticated의 권한은 모두 회수함
--   - 프로젝트에서 「Grant API access to new tables automatically」를 껐으므로
--     service_role에 필요한 권한만 명시적으로 줌(PLAN Task 0 Step 3)
--   - 서버 코드의 실수에 대비해 핵심 규칙은 아래 트리거와 함수로 DB가 한 번 더 막음
--
-- 실행: Supabase SQL Editor에 통째로 붙여 넣어 실행함. 다시 실행해도 되게 씀
--   (테이블은 if not exists라, 이미 있는 테이블의 열과 제약은 바꾸지 않음)
-- 시간 판정은 모두 DB의 now()를 씀(트랜잭션 시작 시각)
-- 오류 메시지는 'qz:'로 시작함. 서버는 이 오류를 「막힘」으로 바꿔 보임

-- ============================================================
-- 1. 테이블
-- ============================================================

create table if not exists public.qz_profiles (
  user_id      uuid primary key references auth.users (id),
  display_name text not null
               check (char_length(display_name) between 1 and 20 and btrim(display_name) <> ''),
  role         text not null check (role in ('setter', 'player')),
  created_at   timestamptz not null default now()
);

create table if not exists public.qz_contests (
  id            uuid primary key default gen_random_uuid(),
  setter_id     uuid not null references public.qz_profiles (user_id),
  title         text not null check (char_length(title) between 1 and 100 and btrim(title) <> ''),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  source_text   text not null default '' check (char_length(source_text) <= 20000),
  source_origin text not null default '' check (char_length(source_origin) <= 500),
  created_at    timestamptz not null default now(),
  constraint qz_contests_duration
    check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);
create index if not exists qz_contests_setter_idx on public.qz_contests (setter_id);
create index if not exists qz_contests_starts_idx on public.qz_contests (starts_at);

create table if not exists public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 1000 and btrim(body) <> ''),
  choices         text[] not null
                  check (array_ndims(choices) = 1
                         and array_length(choices, 1) = 4
                         and array_position(choices, null) is null
                         and char_length(array_to_string(choices, '')) <= 800),
  correct_choice  smallint not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '' check (char_length(criterion) <= 1000),
  evidence        text not null default '' check (char_length(evidence) <= 1000),
  evidence_source text not null default '' check (char_length(evidence_source) <= 1000),
  origin          text not null default 'manual' check (origin in ('manual', 'ai')),
  created_at      timestamptz not null default now()
);
create index if not exists qz_questions_contest_idx on public.qz_questions (contest_id);

create table if not exists public.qz_attempts (
  id           uuid primary key default gen_random_uuid(),
  contest_id   uuid not null references public.qz_contests (id),
  player_id    uuid not null references public.qz_profiles (user_id),
  started_at   timestamptz not null default now(),
  submitted_at timestamptz,
  score        integer check (score >= 0),
  is_late      boolean,
  leave_count  integer not null default 0 check (leave_count >= 0),
  layout       jsonb not null check (jsonb_typeof(layout) = 'array'),
  -- 한 대회에 한 번만 응시(R-42)
  constraint qz_attempts_once unique (contest_id, player_id),
  -- 제출 전에는 셋 다 비어 있고, 제출 뒤에는 셋 다 채워져 있음
  constraint qz_attempts_submit_fields
    check ((submitted_at is null and score is null and is_late is null)
        or (submitted_at is not null and score is not null and is_late is not null)),
  -- 지각이면 0점(공고 2.2절 5번)
  constraint qz_attempts_late_zero check (is_late is not true or score = 0)
);
create index if not exists qz_attempts_contest_idx on public.qz_attempts (contest_id);

create table if not exists public.qz_responses (
  attempt_id  uuid not null references public.qz_attempts (id),
  question_id uuid not null references public.qz_questions (id),
  choice      smallint not null check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);

-- ============================================================
-- 2. 트리거(설계 5장 T1~T8)
-- ============================================================

-- T1 qz_profiles: 역할과 사용자 번호는 바꿀 수 없음. 행을 지울 수도 없음(지우고 다시 넣어 역할을 바꾸는 것을 막음)
create or replace function public.qz_t1_profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'qz: 프로필은 지울 수 없음';
  end if;
  if new.user_id is distinct from old.user_id or new.role is distinct from old.role then
    raise exception 'qz: 역할은 바꿀 수 없음';
  end if;
  return new;
end;
$$;

drop trigger if exists qz_t1_profiles_guard on public.qz_profiles;
create trigger qz_t1_profiles_guard
  before update or delete on public.qz_profiles
  for each row execute function public.qz_t1_profiles_guard();

-- T2 qz_contests 추가: 개최자는 출제자여야 하고, 시작 시각은 지금 이후여야 함
create or replace function public.qz_t2_contests_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.qz_profiles p where p.user_id = new.setter_id and p.role = 'setter'
  ) then
    raise exception 'qz: 출제자만 대회를 개최할 수 있음';
  end if;
  if new.starts_at <= now() then
    raise exception 'qz: 시작 시각은 지금 이후여야 함';
  end if;
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists qz_t2_contests_insert on public.qz_contests;
create trigger qz_t2_contests_insert
  before insert on public.qz_contests
  for each row execute function public.qz_t2_contests_insert();

-- T3 qz_contests 수정·삭제: 시작 시각이 지난 대회는 바꾸거나 지울 수 없음
--    시작 전이라도 개최자와 번호는 바꿀 수 없고, 시작 시각을 지금 이전으로 옮길 수 없음
create or replace function public.qz_t3_contests_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.starts_at <= now() then
    raise exception 'qz: 시작한 대회는 바꿀 수 없음';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if new.id is distinct from old.id or new.setter_id is distinct from old.setter_id
     or new.created_at is distinct from old.created_at then
    raise exception 'qz: 대회의 개최자와 번호는 바꿀 수 없음';
  end if;
  if new.starts_at <= now() then
    raise exception 'qz: 시작 시각은 지금 이후여야 함';
  end if;
  return new;
end;
$$;

drop trigger if exists qz_t3_contests_lock on public.qz_contests;
create trigger qz_t3_contests_lock
  before update or delete on public.qz_contests
  for each row execute function public.qz_t3_contests_lock();

-- T4 qz_questions 추가·수정·삭제: 그 대회의 시작 시각이 지난 뒤에는 모든 변경을 막음
--    새 문항은 초안(approved = false)으로만 넣음. 문항을 다른 대회로 옮길 수 없음
create or replace function public.qz_t4_questions_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_contest uuid := case when tg_op = 'DELETE' then old.contest_id else new.contest_id end;
  v_starts  timestamptz;
begin
  select c.starts_at into v_starts from public.qz_contests c where c.id = v_contest;
  -- 대회가 지워지면서 문항이 함께 지워지는 경우(on delete cascade)는 T3이 이미 검사함
  if v_starts is not null and v_starts <= now() then
    raise exception 'qz: 시작한 대회의 문항은 바꿀 수 없음';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.approved then
      raise exception 'qz: 문항은 초안으로만 넣을 수 있음';
    end if;
    new.created_at := now();
  else
    if new.id is distinct from old.id or new.contest_id is distinct from old.contest_id
       or new.created_at is distinct from old.created_at then
      raise exception 'qz: 문항의 번호와 대회는 바꿀 수 없음';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists qz_t4_questions_lock on public.qz_questions;
create trigger qz_t4_questions_lock
  before insert or update or delete on public.qz_questions
  for each row execute function public.qz_t4_questions_lock();

-- T8 qz_questions 승인: 승인한 상태(approved = true)인 문항은 승인 조건(공고 2.5절 3번, R-25)을 지켜야 함
--    서버의 checkApprovable(lib/rules/approval.ts)과 같은 조건. 줄바꿈은 \n으로 맞추고 앞뒤 공백을 뺀 뒤 비교함
create or replace function public.qz_norm(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.btrim(
    pg_catalog.replace(pg_catalog.replace(coalesce(p, ''), E'\r\n', E'\n'), E'\r', E'\n'),
    E' \t\n\f\v')
$$;

create or replace function public.qz_t8_questions_approve()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_source text;
begin
  if not new.approved then
    return new;
  end if;
  if public.qz_norm(new.body || ' ' || array_to_string(new.choices, ' ')) ~ '(가장|최초|최고|제일|최대|최소)'
     and public.qz_norm(new.criterion) = '' then
    raise exception 'qz: 최상급 표현이 있어 판단 기준이 필요함';
  end if;
  if public.qz_norm(new.evidence) = '' then
    raise exception 'qz: 근거 문장이 없음';
  end if;
  select c.source_text into v_source from public.qz_contests c where c.id = new.contest_id;
  if strpos(public.qz_norm(v_source), public.qz_norm(new.evidence)) = 0 then
    raise exception 'qz: 근거 문장이 자료에 없음';
  end if;
  if public.qz_norm(new.evidence_source) = '' then
    raise exception 'qz: 근거의 출처가 없음';
  end if;
  if (select count(distinct public.qz_norm(x)) from unnest(new.choices) as x) <> 4 then
    raise exception 'qz: 선택지 4개가 서로 달라야 함';
  end if;
  return new;
end;
$$;

drop trigger if exists qz_t8_questions_approve on public.qz_questions;
create trigger qz_t8_questions_approve
  before insert or update on public.qz_questions
  for each row execute function public.qz_t8_questions_approve();

-- T5 qz_attempts 추가: 응시자만, 진행 중인 대회에만, 승인 문항이 5~20개일 때만 응시를 시작함
--    started_at은 DB 시각으로 덮어씀. layout은 그 대회의 승인 문항을 한 번씩 담고 선택지 순서는 1~4를 한 번씩 담아야 함
create or replace function public.qz_t5_attempts_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_starts   timestamptz;
  v_ends     timestamptz;
  v_approved integer;
begin
  if not exists (
    select 1 from public.qz_profiles p where p.user_id = new.player_id and p.role = 'player'
  ) then
    raise exception 'qz: 응시자만 응시할 수 있음';
  end if;

  select c.starts_at, c.ends_at into v_starts, v_ends
  from public.qz_contests c where c.id = new.contest_id;
  if v_starts is null or now() < v_starts or now() >= v_ends then
    raise exception 'qz: 진행 중인 대회가 아님';
  end if;

  select count(*) into v_approved
  from public.qz_questions q where q.contest_id = new.contest_id and q.approved;
  if v_approved < 5 or v_approved > 20 then
    raise exception 'qz: 승인한 문항이 5개 이상 20개 이하일 때만 응시할 수 있음';
  end if;

  -- layout 검사
  if jsonb_typeof(new.layout) <> 'array' or jsonb_array_length(new.layout) <> v_approved then
    raise exception 'qz: 문항 배치가 맞지 않음';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(new.layout) as e
    where jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e -> 'questionId') <> 'string'
       or jsonb_typeof(e -> 'choiceOrder') <> 'array'
       or coalesce((select array_agg(o order by o) from jsonb_array_elements_text(e -> 'choiceOrder') as o), '{}')
          <> array['1', '2', '3', '4']
  ) then
    raise exception 'qz: 문항 배치가 맞지 않음';
  end if;
  if (select count(distinct e ->> 'questionId') from jsonb_array_elements(new.layout) as e) <> v_approved
     or exists (
       select 1
       from jsonb_array_elements(new.layout) as e
       where not exists (
         select 1 from public.qz_questions q
         where q.id::text = e ->> 'questionId' and q.contest_id = new.contest_id and q.approved
       )
     ) then
    raise exception 'qz: 문항 배치가 맞지 않음';
  end if;

  new.started_at   := now();
  new.submitted_at := null;
  new.score        := null;
  new.is_late      := null;
  new.leave_count  := 0;
  return new;
end;
$$;

drop trigger if exists qz_t5_attempts_insert on public.qz_attempts;
create trigger qz_t5_attempts_insert
  before insert on public.qz_attempts
  for each row execute function public.qz_t5_attempts_insert();

-- T6 qz_attempts 수정·삭제
--    - 응시 행은 지울 수 없음(지우고 다시 응시하는 것을 막음)
--    - 제출한 응시는 아무것도 바꿀 수 없음
--    - 번호, 대회, 응시자, 시작 시각, 배치는 바꿀 수 없음
--    - 화면 이탈 횟수는 줄일 수 없음
--    - 제출 칸(submitted_at, score, is_late)은 qz_submit_attempt 함수 안에서만 채울 수 있음
create or replace function public.qz_t6_attempts_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'qz: 응시는 지울 수 없음';
  end if;
  if old.submitted_at is not null then
    raise exception 'qz: 제출한 응시는 바꿀 수 없음';
  end if;
  if new.id is distinct from old.id
     or new.contest_id is distinct from old.contest_id
     or new.player_id is distinct from old.player_id
     or new.started_at is distinct from old.started_at
     or new.layout is distinct from old.layout then
    raise exception 'qz: 응시의 기본 정보는 바꿀 수 없음';
  end if;
  if new.leave_count < old.leave_count then
    raise exception 'qz: 화면 이탈 횟수는 줄일 수 없음';
  end if;
  if (new.submitted_at is not null or new.score is not null or new.is_late is not null)
     and coalesce(current_setting('qz.submitting', true), '') <> 'on' then
    raise exception 'qz: 제출은 제출 함수로만 할 수 있음';
  end if;
  return new;
end;
$$;

drop trigger if exists qz_t6_attempts_guard on public.qz_attempts;
create trigger qz_t6_attempts_guard
  before update or delete on public.qz_attempts
  for each row execute function public.qz_t6_attempts_guard();

-- T7 qz_responses 추가·수정·삭제: 제출한 응시의 답안은 바꿀 수 없음
--    답안은 그 응시의 배치(layout)에 있는 문항에만 넣을 수 있음
create or replace function public.qz_t7_responses_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_attempt uuid := case when tg_op = 'DELETE' then old.attempt_id else new.attempt_id end;
  v_submitted timestamptz;
  v_layout jsonb;
begin
  select a.submitted_at, a.layout into v_submitted, v_layout
  from public.qz_attempts a where a.id = v_attempt;
  if v_submitted is not null then
    raise exception 'qz: 제출한 답안은 바꿀 수 없음';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE'
     and (new.attempt_id is distinct from old.attempt_id or new.question_id is distinct from old.question_id) then
    raise exception 'qz: 답안의 응시와 문항은 바꿀 수 없음';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(v_layout) as e where e ->> 'questionId' = new.question_id::text
  ) then
    raise exception 'qz: 이 응시의 문항이 아님';
  end if;
  return new;
end;
$$;

drop trigger if exists qz_t7_responses_guard on public.qz_responses;
create trigger qz_t7_responses_guard
  before insert or update or delete on public.qz_responses
  for each row execute function public.qz_t7_responses_guard();

-- ============================================================
-- 3. 함수(서버만 부름)
-- ============================================================

-- 제출: 응시 행 잠금 → 주인과 미제출 확인 → 답안 저장 → 제출 시각 → 지각 판정 → 점수 계산
-- p_answers: [{"question_id": "...", "choice": 1}] (섞기 전 번호). 그 응시의 배치에 있는 문항, 1~4만 저장함
create or replace function public.qz_submit_attempt(p_attempt_id uuid, p_player_id uuid, p_answers jsonb)
returns table (score integer, is_late boolean)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_attempt public.qz_attempts%rowtype;
  v_late    boolean;
  v_score   integer;
begin
  select * into v_attempt from public.qz_attempts a where a.id = p_attempt_id for update;
  if not found or v_attempt.player_id is distinct from p_player_id then
    raise exception 'qz: 응시를 찾을 수 없음';
  end if;
  if v_attempt.submitted_at is not null then
    raise exception 'qz: 이미 제출함';
  end if;
  if p_answers is not null and jsonb_typeof(p_answers) <> 'array' then
    raise exception 'qz: 답안 형식이 맞지 않음';
  end if;

  insert into public.qz_responses as r (attempt_id, question_id, choice)
  select distinct on (x ->> 'question_id')
         p_attempt_id, (x ->> 'question_id')::uuid, (x ->> 'choice')::smallint
  from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb)) as x
  where jsonb_typeof(x) = 'object'
    and (x ->> 'choice') ~ '^[1-4]$'
    and exists (
      select 1 from jsonb_array_elements(v_attempt.layout) as e
      where e ->> 'questionId' = x ->> 'question_id'
    )
  order by x ->> 'question_id'
  on conflict (attempt_id, question_id) do update set choice = excluded.choice;

  v_late := now() - v_attempt.started_at > interval '5 minutes';

  if v_late then
    v_score := 0;
  else
    select count(*) into v_score
    from public.qz_responses r
    join public.qz_questions q on q.id = r.question_id
    where r.attempt_id = p_attempt_id
      and q.contest_id = v_attempt.contest_id
      and r.choice = q.correct_choice;
  end if;

  perform set_config('qz.submitting', 'on', true);
  update public.qz_attempts a
     set submitted_at = now(), score = v_score, is_late = v_late
   where a.id = p_attempt_id;
  perform set_config('qz.submitting', 'off', true);

  return query select v_score, v_late;
end;
$$;

-- 화면 이탈 기록: 주인이고 미제출일 때만 1 늘리고 새 값을 돌려줌
create or replace function public.qz_increment_leave(p_attempt_id uuid, p_player_id uuid)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.qz_attempts a
     set leave_count = a.leave_count + 1
   where a.id = p_attempt_id and a.player_id = p_player_id and a.submitted_at is null
  returning a.leave_count into v_count;
  if v_count is null then
    raise exception 'qz: 기록할 수 있는 응시가 없음';
  end if;
  return v_count;
end;
$$;

-- ============================================================
-- 4. 권한
-- ============================================================

-- 테이블: RLS 켬, 정책 없음. anon, authenticated는 권한 없음. service_role은 읽기·쓰기만
alter table public.qz_profiles  enable row level security;
alter table public.qz_contests  enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts  enable row level security;
alter table public.qz_responses enable row level security;

revoke all on table public.qz_profiles, public.qz_contests, public.qz_questions,
                    public.qz_attempts, public.qz_responses
  from public, anon, authenticated, service_role;

grant select, insert, update, delete on table public.qz_profiles, public.qz_contests,
                                             public.qz_questions, public.qz_attempts,
                                             public.qz_responses
  to service_role;

-- 함수: 서버가 부르는 두 함수만 service_role에 실행 권한을 줌
revoke execute on function public.qz_submit_attempt(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.qz_increment_leave(uuid, uuid)       from public, anon, authenticated;
grant  execute on function public.qz_submit_attempt(uuid, uuid, jsonb) to service_role;
grant  execute on function public.qz_increment_leave(uuid, uuid)       to service_role;

-- 트리거 함수와 보조 함수: 누구에게도 직접 실행 권한을 주지 않음(트리거로만 실행됨)
revoke execute on function public.qz_t1_profiles_guard()    from public, anon, authenticated, service_role;
revoke execute on function public.qz_t2_contests_insert()   from public, anon, authenticated, service_role;
revoke execute on function public.qz_t3_contests_lock()     from public, anon, authenticated, service_role;
revoke execute on function public.qz_t4_questions_lock()    from public, anon, authenticated, service_role;
revoke execute on function public.qz_t5_attempts_insert()   from public, anon, authenticated, service_role;
revoke execute on function public.qz_t6_attempts_guard()    from public, anon, authenticated, service_role;
revoke execute on function public.qz_t7_responses_guard()   from public, anon, authenticated, service_role;
revoke execute on function public.qz_t8_questions_approve() from public, anon, authenticated, service_role;
revoke execute on function public.qz_norm(text)             from public, anon, authenticated;
grant  execute on function public.qz_norm(text)             to service_role;
