import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }
  
  try {
    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('members')
      .select('id, name, phone_last4, is_active, created_at')
      .order('created_at', { ascending: true })

    if (error) {
      console.error('Supabase Query Error Details:', error) // 👈 이 부분이 터미널에 상세히 찍힙니다
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    
    return NextResponse.json({ members: data })
  } catch (err: any) {
    console.error('API Catch Error:', err) // 👈 예외 발생 시 상세 내용 출력
    return NextResponse.json({ error: err.message || '서버 에러 발생' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }

  const { name, phone_last4 } = await request.json()

  if (!name?.trim() || !/^\d{4}$/.test(phone_last4)) {
    return NextResponse.json(
      { error: '이름과 전화번호 뒷 4자리(숫자)를 정확히 입력해주세요.' },
      { status: 400 }
    )
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('members')
    .insert({ name: name.trim(), phone_last4 })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // 새 참여자용 휴식상태 초기 행도 함께 생성
  await supabase.from('rest_status').insert({ member_id: data.id })

  return NextResponse.json({ member: data })
}

export async function PATCH(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }

  const { memberId, name, phone_last4, is_active } = await request.json()

  if (!memberId) {
    return NextResponse.json({ error: 'memberId가 필요해요.' }, { status: 400 })
  }

  const supabase = createAdminClient()

  // is_active만 바꾸는 요청(재활성화 등)은 이름/전화번호 검증을 건너뜁니다.
  if (name === undefined && phone_last4 === undefined && typeof is_active === 'boolean') {
    const { data, error } = await supabase
      .from('members')
      .update({ is_active })
      .eq('id', memberId)
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ member: data })
  }

  if (!name?.trim() || !/^\d{4}$/.test(phone_last4)) {
    return NextResponse.json(
      { error: '이름과 전화번호 뒷 4자리(숫자)를 정확히 입력해주세요.' },
      { status: 400 }
    )
  }

  const { data, error } = await supabase
    .from('members')
    .update({ name: name.trim(), phone_last4 })
    .eq('id', memberId)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ member: data })
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }
  const { memberId } = await request.json()
  const supabase = createAdminClient()
  // 완전 삭제 대신 비활성화 (기록 보존)
  const { error } = await supabase.from('members').update({ is_active: false }).eq('id', memberId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}