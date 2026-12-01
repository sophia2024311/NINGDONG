import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { calcMemberPeriodStats } from '@/lib/stats'

// .env.local / Vercel 환경변수
//   CRON_SECRET=아무-랜덤-문자열
// Vercel Cron은 이 값을 Authorization: Bearer <CRON_SECRET> 헤더로 자동 전달합니다.
export async function GET(request: Request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()

  // 1. 이번에 정리할 기간 결정 (마지막 아카이브 다음날 ~ 오늘)
  const { data: log } = await supabase.from('archive_log').select('last_period_end').eq('id', 1).single()

  const periodEnd = new Date().toISOString().split('T')[0]
  const periodStart = log?.last_period_end
    ? new Date(new Date(log.last_period_end).getTime() + 86400000).toISOString().split('T')[0]
    : (() => {
        const d = new Date()
        d.setMonth(d.getMonth() - 3)
        return d.toISOString().split('T')[0]
      })()

  // 3개월이 채 안 지났으면 아무 것도 하지 않음 (매달 호출되어도 안전)
  const monthsDiff =
    (new Date(periodEnd).getFullYear() - new Date(periodStart).getFullYear()) * 12 +
    (new Date(periodEnd).getMonth() - new Date(periodStart).getMonth())
  if (monthsDiff < 3) {
    return NextResponse.json({ skipped: true, reason: '아직 3개월이 지나지 않았어요.' })
  }

  // 2. 전체 참여자 + 해당 기간 체크인/휴식상태 가져오기
  const [{ data: members }, { data: checkins }, { data: restRows }, { data: restWeekRows }] = await Promise.all([
    supabase.from('members').select('id, name'),
    supabase
      .from('checkins')
      .select('member_id, week_start, photo_url')
      .gte('week_start', periodStart)
      .lte('week_start', periodEnd),
    supabase
      .from('rest_status')
      .select('member_id, short_rest_week_start, long_rest_active, long_rest_effective_from, long_rest_resume_from'),
    supabase
      .from('rest_weeks')
      .select('member_id, week_start')
      .gte('week_start', periodStart)
      .lte('week_start', periodEnd),
  ])

  if (!members) return NextResponse.json({ error: '참여자 조회 실패' }, { status: 500 })

  // 3. 참여자별 주차별 사진 장수 집계 → 통계 계산
  const archiveRows = members.map((m) => {
    const myCheckins = (checkins ?? []).filter((c) => c.member_id === m.id)
    const photoCountByWeek: Record<string, number> = {}
    for (const c of myCheckins) {
      photoCountByWeek[c.week_start] = (photoCountByWeek[c.week_start] ?? 0) + 1
    }
    const myRest = (restRows ?? []).find((r) => r.member_id === m.id) ?? null
    const myForcedRest = (restWeekRows ?? []).filter((r) => r.member_id === m.id).map((r) => r.week_start)
    const stats = calcMemberPeriodStats(m.id, m.name, photoCountByWeek, myRest, periodStart, periodEnd, myForcedRest)
    return {
      member_id: stats.memberId,
      member_name: stats.memberName,
      period_start: periodStart,
      period_end: periodEnd,
      total_weeks: stats.totalWeeks,
      success_weeks: stats.successWeeks,
      fail_weeks: stats.failWeeks,
      rest_weeks: stats.restWeeks,
      success_rate: stats.successRate,
    }
  })

  if (archiveRows.length > 0) {
    const { error: archiveError } = await supabase.from('stats_archive').insert(archiveRows)
    if (archiveError) return NextResponse.json({ error: archiveError.message }, { status: 500 })
  }

  // 4. 사진은 삭제하지 않고 archive_photos로 이관 (이미 저화질 압축된 상태라 계속 열람 가능)
  const memberNameById = new Map(members.map((m) => [m.id, m.name]))
  const photoRows = (checkins ?? []).map((c) => ({
    member_id: c.member_id,
    member_name: memberNameById.get(c.member_id) ?? '알 수 없음',
    week_start: c.week_start,
    photo_url: c.photo_url,
  }))
  if (photoRows.length > 0) {
    const { error: photoArchiveError } = await supabase.from('archive_photos').insert(photoRows)
    if (photoArchiveError) return NextResponse.json({ error: photoArchiveError.message }, { status: 500 })
  }

  // 5. checkins 레코드 삭제 (스토리지 파일은 archive_photos가 URL로 계속 참조하므로 보존)
  await supabase.from('checkins').delete().gte('week_start', periodStart).lte('week_start', periodEnd)

  // 6. 휴동 신청 초기화 (장기휴동 상태는 그대로 유지)
  await supabase.from('rest_status').update({ short_rest_week_start: null }).not('member_id', 'is', null)

  // 7. 아카이브 로그 갱신
  await supabase.from('archive_log').update({ last_period_end: periodEnd }).eq('id', 1)

  return NextResponse.json({ ok: true, periodStart, periodEnd, archived: archiveRows.length })
}
