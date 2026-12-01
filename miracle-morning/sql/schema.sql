-- ============================================
-- 미라클모닝 인증 앱 DB 스키마 v3
-- - 주 1회, 사진 3장 이상 업로드 시 성공
-- - 휴동(이번주/차주) + 장기휴동(상시 신청, 차주부터 적용) 분리
-- ============================================

create table members (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  phone_last4 text not null,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

-- 인증 사진 (한 주에 여러 장, week_start = 그 주의 월요일)
create table checkins (
  id uuid default gen_random_uuid() primary key,
  member_id uuid references members(id) on delete cascade not null,
  week_start date not null,
  photo_url text not null,
  storage_path text not null,
  created_at timestamptz default now()
);

create index idx_checkins_member_week on checkins(member_id, week_start);

-- 휴식 상태 (참여자당 1행)
create table rest_status (
  member_id uuid references members(id) on delete cascade primary key,

  -- 휴동: 특정 한 주만 쉬는 것 (이번주는 월요일에만, 차주는 언제나 신청 가능)
  short_rest_week_start date,

  -- 장기휴동: 상시 신청 가능하지만 항상 '차주'부터 적용됨
  long_rest_active boolean not null default false,        -- 현재 ON/OFF 표시용
  long_rest_effective_from date,                            -- 이 주(월요일)부터 휴식으로 집계
  long_rest_resume_from date,                               -- 이 주(월요일)부터 다시 정상 집계

  updated_at timestamptz default now()
);

-- 3개월 정리 후에도 사진 자체는 계속 볼 수 있도록 옮겨 담는 테이블
-- (원본은 업로드 시 이미 저화질로 압축되어 있어 용량 부담이 적음)
create table archive_photos (
  id uuid default gen_random_uuid() primary key,
  member_id uuid references members(id) on delete cascade not null,
  member_name text not null,
  week_start date not null,
  photo_url text not null,
  created_at timestamptz default now()
);
create index idx_archive_photos_week on archive_photos(week_start);

create table stats_archive (
  id uuid default gen_random_uuid() primary key,
  member_id uuid references members(id) on delete cascade not null,
  member_name text not null,
  period_start date not null,
  period_end date not null,
  total_weeks int not null,
  success_weeks int not null,
  fail_weeks int not null,
  rest_weeks int not null,
  success_rate numeric(5,2) not null,
  created_at timestamptz default now()
);

-- 실패 주차의 벌금 입금 여부 (본인/관리자 모두 체크 가능)
create table week_fines (
  member_id uuid references members(id) on delete cascade not null,
  week_start date not null,
  paid boolean not null default false,
  paid_at timestamptz,
  marked_by text check (marked_by in ('member', 'admin')),
  primary key (member_id, week_start)
);

-- 관리자가 지정한 '지난 주차 휴식' (휴동 신청 기록이 덮어써져도 남는 이력)
create table rest_weeks (
  member_id uuid references members(id) on delete cascade not null,
  week_start date not null,
  created_at timestamptz default now(),
  primary key (member_id, week_start)
);

create table archive_log (
  id int primary key default 1,
  last_period_end date,
  constraint single_row check (id = 1)
);
insert into archive_log (id, last_period_end) values (1, null);

-- ============================================
-- RLS
-- ============================================
alter table members enable row level security;
alter table checkins enable row level security;
alter table rest_status enable row level security;
alter table stats_archive enable row level security;
alter table archive_photos enable row level security;
alter table week_fines enable row level security;
alter table rest_weeks enable row level security;

create view members_public as
  select id, name, is_active from members where is_active = true;
grant select on members_public to anon, authenticated;

create policy "누구나 인증기록 조회" on checkins for select using (true);
create policy "누구나 휴식상태 조회" on rest_status for select using (true);
create policy "누구나 통계 조회" on stats_archive for select using (true);
create policy "누구나 아카이브 사진 조회" on archive_photos for select using (true);
create policy "누구나 벌금기록 조회" on week_fines for select using (true);
create policy "누구나 휴식주차 조회" on rest_weeks for select using (true);
-- 쓰기는 전부 service role(API 라우트)에서만 수행

-- Storage: 대시보드에서 'checkins' 버킷을 Public으로 생성하세요.
