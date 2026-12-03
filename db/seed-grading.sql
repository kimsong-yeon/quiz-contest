-- 채점용 계정 5개의 qz_profiles 행(공고 4장 1번, PLAN Task 5 Step 4)
-- 계정(auth.users)은 사용자가 Supabase 대시보드의 Add user(Auto confirm user)로 만듦. 비밀번호는 이 파일에 없음
-- 이메일로 auth.users의 id를 찾아 넣음. 한 번만 실행함(다시 실행하면 기본 키 충돌로 오류가 나고 아무것도 바뀌지 않음)
insert into public.qz_profiles (user_id, display_name, role)
select u.id, v.display_name, v.role
from (values
  ('haewoong150+setter1@gmail.com', '출제자1', 'setter'),
  ('haewoong150+setter2@gmail.com', '출제자2', 'setter'),
  ('haewoong150+player1@gmail.com', '응시자1', 'player'),
  ('haewoong150+player2@gmail.com', '응시자2', 'player'),
  ('haewoong150+player3@gmail.com', '응시자3', 'player')
) as v(email, display_name, role)
join auth.users u on lower(u.email) = v.email
returning user_id, display_name, role;
