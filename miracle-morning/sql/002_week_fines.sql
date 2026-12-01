-- ============================================
-- 주차별 벌금 입금 여부 (기존 DB에 추가 실행하는 마이그레이션)
-- Supabase > SQL Editor 에서 한 번만 실행하세요.
-- ============================================

create table if not exists week_fines (
  member_id uuid references members(id) on delete cascade not null,
  week_start date not null,                       -- 그 주의 월요일
  paid boolean not null default false,            -- 입금 여부
  paid_at timestamptz,                            -- 입금 체크한 시각
  marked_by text check (marked_by in ('member', 'admin')),  -- 누가 체크했는지
  primary key (member_id, week_start)
);

alter table week_fines enable row level security;
create policy "누구나 벌금기록 조회" on week_fines for select using (true);
-- 쓰기는 service role(/api/fines)에서만 수행
