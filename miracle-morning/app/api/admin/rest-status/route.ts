import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

// 항상 전체 상태(short/long)를 함께 받아서 upsert 하는 방식.
// 클라이언트에서 현재 상태를 기반으로 원하는 필드만 바꿔서 전체를 보내주면 됩니다.
export async function PATCH(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }

  const {
    memberId,
    short_rest_week_start,
    long_rest_active,
    long_rest_effective_from,
    long_rest_resume_from,
  } = await request.json()

  if (!memberId) {
    return NextResponse.json({ error: 'memberId가 필요해요.' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('rest_status')
    .update({
      short_rest_week_start: short_rest_week_start ?? null,
      long_rest_active: long_rest_active ?? false,
      long_rest_effective_from: long_rest_effective_from ?? null,
      long_rest_resume_from: long_rest_resume_from ?? null,
    })
    .eq('member_id', memberId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ rest: data })
}
