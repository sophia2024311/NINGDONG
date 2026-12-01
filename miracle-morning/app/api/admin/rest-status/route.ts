import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

// 관리자 전용: 지난 주차를 '휴식'으로 지정/해제
// body: { memberId, weekStart('YYYY-MM-DD' 월요일), rest: boolean }
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }

  const { memberId, weekStart, rest } = await request.json()

  if (!memberId || typeof rest !== 'boolean') {
    return NextResponse.json({ error: 'memberId와 rest 값이 필요해요.' }, { status: 400 })
  }
  if (typeof weekStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return NextResponse.json({ error: '주차 형식이 올바르지 않아요.' }, { status: 400 })
  }
  if (new Date(`${weekStart}T00:00:00Z`).getUTCDay() !== 1) {
    return NextResponse.json({ error: '월요일 날짜만 사용할 수 있어요.' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { error } = rest
    ? await supabase
        .from('rest_weeks')
        .upsert({ member_id: memberId, week_start: weekStart }, { onConflict: 'member_id,week_start' })
    : await supabase.from('rest_weeks').delete().eq('member_id', memberId).eq('week_start', weekStart)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
