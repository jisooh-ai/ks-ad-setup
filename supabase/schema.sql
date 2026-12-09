-- 광고 세팅 자동화 실행 기록 (마케팅 OS Supabase 프로젝트에 추가 · 접두어 as_)
-- 한 줄 = 매체에 보낸 작업 1건. 키워드는 100개 묶음이 한 줄이라 용량 부담이 작음(1,000줄 ≈ 1MB 미만).
create table if not exists public.as_setup_log (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  run_id      text not null,
  step_no     int  not null default 0,
  user_name   text not null default '',
  media       text not null,
  account     text not null,
  op          text not null,
  label       text not null default '',
  ok          boolean not null,
  request     jsonb not null default '{}'::jsonb,
  response    jsonb not null default '{}'::jsonb
);
create index if not exists as_setup_log_run_idx on public.as_setup_log (run_id, step_no);
create index if not exists as_setup_log_created_idx on public.as_setup_log (created_at desc);

-- 화면(공개 키)에서는 읽기·쓰기 불가. 서버 함수(service role)만 기록.
alter table public.as_setup_log enable row level security;
