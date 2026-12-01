import { NextResponse } from 'next/server'
import { getMemberSession, isAdmin } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

// 벌금 입금/미입금 체크
// - 참여자 본인: { weekStart, paid }                → 로그인한 본인 기록만 수정
// - 관리자:      { memberId, weekStart, paid }      → 누구든 수정 (관리자 쿠키 필요)
export async function POST(request: Request) {
  const { memberId: targetId, weekStart, paid } = await request.json()

  // weekStart는 'YYYY-MM-DD' 형식의 월요일이어야 함
  if (typeof weekStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    return NextResponse.json({ error: '주차 형식이 올바르지 않아요.' }, { status: 400 })
  }
  if (new Date(`${weekStart}T00:00:00Z`).getUTCDay() !== 1) {
    return NextResponse.json({ error: '월요일 날짜만 사용할 수 있어요.' }, { status: 400 })
  }
  if (typeof paid !== 'boolean') {
    return NextResponse.json({ error: 'paid 값이 필요해요.' }, { status: 400 })
  }

  let memberId: string
  let markedBy: 'member' | 'admin'

  if (targetId) {
    if (!(await isAdmin())) {
      return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
    }
    memberId = targetId
    markedBy = 'admin'
  } else {
    const sessionId = await getMemberSession()
    if (!sessionId) {
      return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
    }
    memberId = sessionId
    markedBy = 'member'
  }

  const supabase = createAdminClient()
  const { error } = await supabase.from('week_fines').upsert(
    {
      member_id: memberId,
      week_start: weekStart,
      paid,
      paid_at: paid ? new Date().toISOString() : null,
      marked_by: paid ? markedBy : null,
    },
    { onConflict: 'member_id,week_start' }
  )

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
