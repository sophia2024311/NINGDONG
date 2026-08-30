import { NextResponse } from 'next/server'
import { isAdmin } from '@/lib/session'
import { createAdminClient } from '@/lib/supabase/admin'

export async function DELETE(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: '권한이 없어요.' }, { status: 403 })
  }

  const { id, source, storage_path } = await request.json()
  if (!id || !source) {
    return NextResponse.json({ error: 'id와 source가 필요해요.' }, { status: 400 })
  }

  const supabase = createAdminClient()

  if (storage_path) {
    await supabase.storage.from('checkins').remove([storage_path])
  }

  const table = source === 'live' ? 'checkins' : 'archive_photos'
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
