-- 퀴즈 대회 DB 정의(공고 2.7.2항: 테이블, 제약, 정책)
--
-- 만든 방법
--   - 클로드가 Supabase MCP(execute_sql, 읽기 전용)로 운영 DB의 시스템 카탈로그를 읽어 내보냄
--   - 내보낸 시각(UTC): 2026-12-07T13:10:02Z, PostgreSQL 17.12
--   - 대상: public 스키마의 qz_ 테이블 5개, 제약 32개, 인덱스 4개, 함수 11개, 트리거 8개, 정책 0개, 권한
--   - 함수 본문은 DB에 저장된 그대로임. 열과 트리거의 설명은 docs/DESIGN.md 4~5장에 있음
--
-- 접근 방식(docs/DESIGN.md 1.2항)
--   - 브라우저는 DB에 직접 요청하지 않음. Next.js 서버만 secret 키(service_role)로 읽고 씀
--   - qz_ 테이블은 RLS를 켜고 정책을 두지 않음(모두 거절). anon, authenticated에는 권한이 없음
--   - 서버 코드의 실수에 대비해 핵심 규칙은 제약, 트리거, 함수로 DB가 한 번 더 막음

-- ============================================================
-- 1. 테이블
-- ============================================================

create table public.qz_profiles (
  user_id uuid not null,
  display_name text not null,
  role text not null,
  created_at timestamp with time zone default now() not null
);

create table public.qz_contests (
  id uuid default gen_random_uuid() not null,
  setter_id uuid not null,
  title text not null,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone not null,
  source_text text default ''::text not null,
  source_origin text default ''::text not null,
  created_at timestamp with time zone default now() not null
);

create table public.qz_questions (
  id uuid default gen_random_uuid() not null,
  contest_id uuid not null,
  body text not null,
  choices text[] not null,
  correct_choice smallint not null,
  approved boolean default false not null,
  criterion text default ''::text not null,
  evidence text default ''::text not null,
  evidence_source text default ''::text not null,
  origin text default 'manual'::text not null,
  created_at timestamp with time zone default now() not null
);

create table public.qz_attempts (
  id uuid default gen_random_uuid() not null,
  contest_id uuid not null,
  player_id uuid not null,
  started_at timestamp with time zone default now() not null,
  submitted_at timestamp with time zone,
  score integer,
  is_late boolean,
  leave_count integer default 0 not null,
  layout jsonb not null
);

create table public.qz_responses (
  attempt_id uuid not null,
  question_id uuid not null,
  choice smallint not null
);

-- ============================================================
-- 2. 제약(기본 키, 유일, 검사, 외래 키)
-- ============================================================

alter table public.qz_profiles add constraint qz_profiles_pkey PRIMARY KEY (user_id);
alter table public.qz_profiles add constraint qz_profiles_display_name_check CHECK ((((char_length(display_name) >= 1) AND (char_length(display_name) <= 20)) AND (btrim(display_name) <> ''::text)));
alter table public.qz_profiles add constraint qz_profiles_role_check CHECK ((role = ANY (ARRAY['setter'::text, 'player'::text])));
alter table public.qz_profiles add constraint qz_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id);

alter table public.qz_contests add constraint qz_contests_pkey PRIMARY KEY (id);
alter table public.qz_contests add constraint qz_contests_duration CHECK ((((ends_at - starts_at) >= '00:06:00'::interval) AND ((ends_at - starts_at) <= '24:00:00'::interval)));
alter table public.qz_contests add constraint qz_contests_source_origin_check CHECK ((char_length(source_origin) <= 500));
alter table public.qz_contests add constraint qz_contests_source_text_check CHECK ((char_length(source_text) <= 20000));
alter table public.qz_contests add constraint qz_contests_title_check CHECK ((((char_length(title) >= 1) AND (char_length(title) <= 100)) AND (btrim(title) <> ''::text)));
alter table public.qz_contests add constraint qz_contests_setter_id_fkey FOREIGN KEY (setter_id) REFERENCES public.qz_profiles(user_id);

alter table public.qz_questions add constraint qz_questions_pkey PRIMARY KEY (id);
alter table public.qz_questions add constraint qz_questions_body_check CHECK ((((char_length(body) >= 1) AND (char_length(body) <= 1000)) AND (btrim(body) <> ''::text)));
alter table public.qz_questions add constraint qz_questions_choices_check CHECK (((array_ndims(choices) = 1) AND (array_length(choices, 1) = 4) AND (array_position(choices, NULL::text) IS NULL) AND (char_length(array_to_string(choices, ''::text)) <= 800)));
alter table public.qz_questions add constraint qz_questions_correct_choice_check CHECK (((correct_choice >= 1) AND (correct_choice <= 4)));
alter table public.qz_questions add constraint qz_questions_criterion_check CHECK ((char_length(criterion) <= 1000));
alter table public.qz_questions add constraint qz_questions_evidence_check CHECK ((char_length(evidence) <= 1000));
alter table public.qz_questions add constraint qz_questions_evidence_source_check CHECK ((char_length(evidence_source) <= 1000));
alter table public.qz_questions add constraint qz_questions_origin_check CHECK ((origin = ANY (ARRAY['manual'::text, 'ai'::text])));
alter table public.qz_questions add constraint qz_questions_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES public.qz_contests(id) ON DELETE CASCADE;

alter table public.qz_attempts add constraint qz_attempts_pkey PRIMARY KEY (id);
alter table public.qz_attempts add constraint qz_attempts_once UNIQUE (contest_id, player_id);
alter table public.qz_attempts add constraint qz_attempts_late_zero CHECK (((is_late IS NOT TRUE) OR (score = 0)));
alter table public.qz_attempts add constraint qz_attempts_layout_check CHECK ((jsonb_typeof(layout) = 'array'::text));
alter table public.qz_attempts add constraint qz_attempts_leave_count_check CHECK ((leave_count >= 0));
alter table public.qz_attempts add constraint qz_attempts_score_check CHECK ((score >= 0));
alter table public.qz_attempts add constraint qz_attempts_submit_fields CHECK ((((submitted_at IS NULL) AND (score IS NULL) AND (is_late IS NULL)) OR ((submitted_at IS NOT NULL) AND (score IS NOT NULL) AND (is_late IS NOT NULL))));
alter table public.qz_attempts add constraint qz_attempts_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES public.qz_contests(id);
alter table public.qz_attempts add constraint qz_attempts_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.qz_profiles(user_id);

alter table public.qz_responses add constraint qz_responses_pkey PRIMARY KEY (attempt_id, question_id);
alter table public.qz_responses add constraint qz_responses_choice_check CHECK (((choice >= 1) AND (choice <= 4)));
alter table public.qz_responses add constraint qz_responses_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES public.qz_attempts(id);
alter table public.qz_responses add constraint qz_responses_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.qz_questions(id);

-- ============================================================
-- 3. 인덱스(제약이 만든 인덱스는 뺌)
-- ============================================================

CREATE INDEX qz_contests_setter_idx ON public.qz_contests USING btree (setter_id);
CREATE INDEX qz_contests_starts_idx ON public.qz_contests USING btree (starts_at);
CREATE INDEX qz_questions_contest_idx ON public.qz_questions USING btree (contest_id);
CREATE INDEX qz_attempts_contest_idx ON public.qz_attempts USING btree (contest_id);

-- ============================================================
-- 4. 함수
-- ============================================================

CREATE OR REPLACE FUNCTION public.qz_norm(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select pg_catalog.btrim(
    pg_catalog.replace(pg_catalog.replace(coalesce(p, ''), E'\r\n', E'\n'), E'\r', E'\n'),
    E' \t\n\f\v')
$function$;

CREATE OR REPLACE FUNCTION public.qz_t1_profiles_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'DELETE' then
    raise exception 'qz: 프로필은 지울 수 없음';
  end if;
  if new.user_id is distinct from old.user_id or new.role is distinct from old.role then
    raise exception 'qz: 역할은 바꿀 수 없음';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.qz_t2_contests_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_t3_contests_lock()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_t4_questions_lock()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_t5_attempts_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_t6_attempts_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_t7_responses_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_t8_questions_approve()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_increment_leave(p_attempt_id uuid, p_player_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.qz_submit_attempt(p_attempt_id uuid, p_player_id uuid, p_answers jsonb)
 RETURNS TABLE(score integer, is_late boolean)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;

-- ============================================================
-- 5. 트리거
-- ============================================================

CREATE TRIGGER qz_t1_profiles_guard BEFORE DELETE OR UPDATE ON public.qz_profiles FOR EACH ROW EXECUTE FUNCTION public.qz_t1_profiles_guard();
CREATE TRIGGER qz_t2_contests_insert BEFORE INSERT ON public.qz_contests FOR EACH ROW EXECUTE FUNCTION public.qz_t2_contests_insert();
CREATE TRIGGER qz_t3_contests_lock BEFORE DELETE OR UPDATE ON public.qz_contests FOR EACH ROW EXECUTE FUNCTION public.qz_t3_contests_lock();
CREATE TRIGGER qz_t4_questions_lock BEFORE INSERT OR DELETE OR UPDATE ON public.qz_questions FOR EACH ROW EXECUTE FUNCTION public.qz_t4_questions_lock();
CREATE TRIGGER qz_t8_questions_approve BEFORE INSERT OR UPDATE ON public.qz_questions FOR EACH ROW EXECUTE FUNCTION public.qz_t8_questions_approve();
CREATE TRIGGER qz_t5_attempts_insert BEFORE INSERT ON public.qz_attempts FOR EACH ROW EXECUTE FUNCTION public.qz_t5_attempts_insert();
CREATE TRIGGER qz_t6_attempts_guard BEFORE DELETE OR UPDATE ON public.qz_attempts FOR EACH ROW EXECUTE FUNCTION public.qz_t6_attempts_guard();
CREATE TRIGGER qz_t7_responses_guard BEFORE INSERT OR DELETE OR UPDATE ON public.qz_responses FOR EACH ROW EXECUTE FUNCTION public.qz_t7_responses_guard();

-- ============================================================
-- 6. 행 수준 보안(RLS)과 정책
-- ============================================================

alter table public.qz_profiles enable row level security;
alter table public.qz_contests enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts enable row level security;
alter table public.qz_responses enable row level security;

-- 정책: 0개

-- ============================================================
-- 7. 권한
-- ============================================================

-- 테이블
revoke all on table public.qz_profiles from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.qz_profiles to service_role;
revoke all on table public.qz_contests from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.qz_contests to service_role;
revoke all on table public.qz_questions from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.qz_questions to service_role;
revoke all on table public.qz_attempts from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.qz_attempts to service_role;
revoke all on table public.qz_responses from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.qz_responses to service_role;

-- 함수
revoke all on function public.qz_norm(text) from public, anon, authenticated, service_role;
grant execute on function public.qz_norm(text) to service_role;
revoke all on function public.qz_t1_profiles_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_t2_contests_insert() from public, anon, authenticated, service_role;
revoke all on function public.qz_t3_contests_lock() from public, anon, authenticated, service_role;
revoke all on function public.qz_t4_questions_lock() from public, anon, authenticated, service_role;
revoke all on function public.qz_t5_attempts_insert() from public, anon, authenticated, service_role;
revoke all on function public.qz_t6_attempts_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_t7_responses_guard() from public, anon, authenticated, service_role;
revoke all on function public.qz_t8_questions_approve() from public, anon, authenticated, service_role;
revoke all on function public.qz_increment_leave(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.qz_increment_leave(uuid,uuid) to service_role;
revoke all on function public.qz_submit_attempt(uuid,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.qz_submit_attempt(uuid,uuid,jsonb) to service_role;
