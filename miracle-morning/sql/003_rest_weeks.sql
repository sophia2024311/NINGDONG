-- ============================================
-- 관리자가 지정하는 '지난 주차 휴식' 기록 (기존 DB에 추가 실행하는 마이그레이션)
-- Supabase > SQL Editor 에서 한 번만 실행하세요.
-- ============================================

create table if not exists rest_weeks (
  member_id uuid references members(id) on delete cascade not null,
  week_start date not null,                       -- 휴식으로 처리할 주의 월요일
  created_at timestamptz default now(),
  primary key (member_id, week_start)
);

alter table rest_weeks enable row level security;
create policy "누구나 휴식주차 조회" on rest_weeks for select using (true);
-- 쓰기는 service role(/api/admin/rest-weeks)에서만 수행
