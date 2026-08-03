import { NextResponse } from 'next/server'
import { getMemberSession } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getMonday, addWeeks, isMondayToday } from '@/lib/week'

export async function POST(request: Request) {
  const memberId = await getMemberSession()
  if (!memberId) {
    return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  }

  const { type, target } = await request.json()
  const supabase = createAdminClient()
  const thisMonday = getMonday(new Date())

  // ---------- 휴동 (한 주만 쉬기) ----------
  if (type === 'short') {
    if (target === 'this' && !isMondayToday()) {
      return NextResponse.json({ error: '이번주 휴동은 월요일에만 신청할 수 있어요.' }, { status: 400 })
    }
    const targetWeek = target === 'this' ? thisMonday : addWeeks(thisMonday, 1)

    const { data: current } = await supabase
      .from('rest_status')
      .select('short_rest_week_start')
      .eq('member_id', memberId)
      .single()

    const alreadySet = current?.short_rest_week_start === targetWeek
    await supabase
      .from('rest_status')
      .upsert(
        { member_id: memberId, short_rest_week_start: alreadySet ? null : targetWeek },
        { onConflict: 'member_id' }
      )
    return NextResponse.json({ ok: true })
  }

  // ---------- 장기휴동 (상시 신청, 항상 차주부터 적용) ----------
  if (type === 'long') {
    if (target === 'on') {
      await supabase.from('rest_status').upsert(
        {
          member_id: memberId,
          long_rest_active: true,
          long_rest_effective_from: addWeeks(thisMonday, 1),
          long_rest_resume_from: null,
        },
        { onConflict: 'member_id' }
      )
    } else if (target === 'off') {
      await supabase.from('rest_status').upsert(
        {
          member_id: memberId,
          long_rest_active: false,
          long_rest_resume_from: addWeeks(thisMonday, 1),
        },
        { onConflict: 'member_id' }
      )
    } else {
      return NextResponse.json({ error: '알 수 없는 요청이에요.' }, { status: 400 })
    }
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: '알 수 없는 요청이에요.' }, { status: 400 })
}
