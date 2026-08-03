import { NextResponse } from 'next/server'
import { setMemberSession } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  const { memberId, phone_last4 } = await request.json()

  if (!memberId || !phone_last4) {
    return NextResponse.json({ error: '입력값이 올바르지 않아요.' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('members')
    .select('id, phone_last4, is_active')
    .eq('id', memberId)
    .single()

  if (error || !data || !data.is_active) {
    return NextResponse.json({ error: '참여자를 찾을 수 없어요.' }, { status: 404 })
  }

  if (data.phone_last4 !== phone_last4) {
    return NextResponse.json({ error: '전화번호 뒷 4자리가 일치하지 않아요.' }, { status: 401 })
  }

  await setMemberSession(data.id)
  return NextResponse.json({ ok: true })
}
