# 미라클모닝 인증 앱 (뼈대 코드 v3)

이메일 인증 없이 이름+전화번호 뒷 4자리로 로그인합니다.
인증은 **주 1회, 사진 3장 이상 업로드 시 성공**입니다.

## 핵심 규칙

**인증**
- 한 주에 한 번, 사진을 여러 장(3장 이상) 한꺼번에 업로드
- 3장 이상 = 성공 / 0~2장 = 실패
- 최대 3주 전 것까지 소급 업로드 가능 ("지난 미션 사진 올리기")

**휴동** (해당 주 1주만 쉬기)
- 이번주 휴동: 월요일에만 신청 가능
- 차주 휴동: 요일 상관없이 언제나 신청 가능

**장기휴동** (기간 제한 없이 쉬기)
- 요일 상관없이 언제나 ON 가능하지만, 항상 **차주부터** 적용
- 사진을 올려서 해제하면 **이번주부터** 다시 통계에 반영
- OFF 버튼으로 해제하면 **차주부터** 다시 통계에 반영

**3개월 자동 정리**
- Vercel Cron이 매달 1일 실행, 마지막 정리 후 3개월이 지났으면:
  1. 참여자별 3개월 통계(성공/실패/휴식 주 수, 성공률)를 `stats_archive`에 저장
  2. 그 기간 사진들을 `archive_photos`로 이관 (사진 파일 자체는 삭제하지 않음 →
     이미 업로드 시 저화질로 압축돼 있어서 계속 열람 가능)
  3. `checkins` 원본 레코드만 정리 (휴동 신청 상태 초기화)

## 1. 설치

```bash
npx create-next-app@latest miracle-morning --typescript --tailwind --app
cd miracle-morning
npm install @supabase/supabase-js browser-image-compression
```

이 폴더의 파일들을 새 프로젝트에 같은 경로로 덮어써 주세요.

## 2. Supabase 설정

1. supabase.com 에서 무료 프로젝트 생성
2. SQL Editor에서 `sql/schema.sql` 실행
3. Storage 탭에서 `checkins` 버킷 생성 → **Public**
4. Settings > API에서 URL, anon key, **service_role key** 복사

## 3. 환경변수 (.env.local)

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxxxxxxx
SUPABASE_SERVICE_ROLE_KEY=xxxxxxxx        # 서버 전용, 절대 노출 금지
SESSION_SECRET=랜덤한-긴-문자열
ADMIN_PASSWORD=모임장만-아는-비밀번호
CRON_SECRET=또다른-랜덤-문자열
```

## 4. 실행 / 초기 세팅

```bash
npm run dev
```

1. `/admin` → `ADMIN_PASSWORD`로 로그인 → 참여자(이름+뒷4자리) 등록
2. 참여자는 `/` → 이름 선택 → 뒷4자리 입력 → 대시보드

## 5. 배포 (Vercel)

GitHub 연결 → 위 6개 환경변수 등록 → 배포. `vercel.json`의 크론 설정으로
매달 1일 자동 정리가 실행됩니다.

## 6. 아직 안 된 것

- 관리자 페이지에서 3개월 이전 통계(`stats_archive`) 추이 그래프
- 사진 클릭 시 큰 화면으로 보기 (지금은 새 탭으로 열림)
- 참여자 본인 과거 성공률 조회 화면
