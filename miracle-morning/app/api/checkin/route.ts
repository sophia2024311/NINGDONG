import { NextResponse } from 'next/server'
import { getMemberSession } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getMonday, addWeeks } from '@/lib/week'

// weekOffset: 0 = 이번주, 1~3 = 지난 1~3주 (지난 미션 사진 올리기)
export async function POST(request: Request) {
  const memberId = await getMemberSession()
  if (!memberId) {
    return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  }

  const formData = await request.formData()
  const files = formData.getAll('files') as File[]
  const weekOffsetRaw = formData.get('weekOffset')
  const weekOffset = Number(weekOffsetRaw ?? 0)

  if (!files || files.length === 0) {
    return NextResponse.json({ error: '사진 파일이 없어요.' }, { status: 400 })
  }
  if (![0, 1, 2, 3].includes(weekOffset)) {
    return NextResponse.json({ error: '올릴 수 없는 주차예요. (최대 3주 전까지)' }, { status: 400 })
  }

  const thisMonday = getMonday(new Date())
  const targetWeek = addWeeks(thisMonday, -weekOffset)

  const supabase = createAdminClient()
  const rows: { member_id: string; week_start: string; photo_url: string; storage_path: string }[] = []

  for (const file of files) {
    const path = `${memberId}/${targetWeek}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
    const arrayBuffer = await file.arrayBuffer()
    const { error: uploadError } = await supabase.storage
      .from('checkins')
      .upload(path, arrayBuffer, { contentType: 'image/jpeg' })
    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 })
    }
    const { data: urlData } = supabase.storage.from('checkins').getPublicUrl(path)
    rows.push({ member_id: memberId, week_start: targetWeek, photo_url: urlData.publicUrl, storage_path: path })
  }

  const { error: insertError } = await supabase.from('checkins').insert(rows)
  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  // 이번주 업로드일 때만: 장기휴동 중이었다면 이번주부터 즉시 정상 집계로 복귀
  if (weekOffset === 0) {
    await supabase
      .from('rest_status')
      .update({ long_rest_active: false, long_rest_resume_from: thisMonday })
      .eq('member_id', memberId)
  }

  return NextResponse.json({ ok: true, weekStart: targetWeek, uploaded: rows.length })
}
