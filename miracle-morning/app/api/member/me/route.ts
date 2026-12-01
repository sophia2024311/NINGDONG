import { NextResponse } from 'next/server'
import { getMemberSession } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const memberId = await getMemberSession()
  if (!memberId) {
    return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('members')
    .select('id, name, created_at')
    .eq('id', memberId)
    .single()

  if (error || !data) {
    return NextResponse.json({ error: '참여자를 찾을 수 없어요.' }, { status: 404 })
  }

  return NextResponse.json({ member: data })
}
