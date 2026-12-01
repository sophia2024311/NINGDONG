'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import CheckinUpload from '@/components/CheckinUpload'
import RestToggle from '@/components/RestToggle'
import WeeklyHistory, { FineRow } from '@/components/WeeklyHistory'
import { getMonday, getWeekResult, generateSummaryText, formatWeekLabel, WeekResult, RestInfo } from '@/lib/week'

type MemberPublic = { id: string; name: string }
type Checkin = { member_id: string; week_start: string }
type RestStatus = RestInfo & { member_id: string }

export default function DashboardPage() {
  const router = useRouter()
  const supabase = createClient()

  const [me, setMe] = useState<{ id: string; name: string; created_at: string } | null>(null)
  const [members, setMembers] = useState<MemberPublic[]>([])
  const [checkins, setCheckins] = useState<Checkin[]>([])
  const [restStatuses, setRestStatuses] = useState<RestStatus[]>([])
  const [archivePhotos, setArchivePhotos] = useState<Checkin[]>([]) // 3개월 정리로 옮겨진 사진
  const [fines, setFines] = useState<FineRow[]>([])
  const [myRestWeeks, setMyRestWeeks] = useState<string[]>([])
  const [copied, setCopied] = useState(false)

  const thisMonday = getMonday(new Date())

  const loadData = useCallback(async () => {
    const meRes = await fetch('/api/member/me')
    if (!meRes.ok) {
      router.push('/')
      return
    }
    const meData = await meRes.json()
    setMe(meData.member)

    const [{ data: memberData }, { data: checkinData }, { data: restData }, { data: archiveData }, { data: fineData }, { data: restWeekData }] =
      await Promise.all([
        supabase.from('members_public').select('id, name'),
        supabase.from('checkins').select('member_id, week_start'),
        supabase
          .from('rest_status')
          .select('member_id, short_rest_week_start, long_rest_active, long_rest_effective_from, long_rest_resume_from'),
        supabase.from('archive_photos').select('member_id, week_start').eq('member_id', meData.member.id),
        supabase.from('week_fines').select('member_id, week_start, paid, marked_by').eq('member_id', meData.member.id),
        supabase.from('rest_weeks').select('week_start').eq('member_id', meData.member.id),
      ])

    setMembers(memberData ?? [])
    setCheckins(checkinData ?? [])
    setRestStatuses((restData as RestStatus[]) ?? [])
    setArchivePhotos(archiveData ?? [])
    setFines((fineData as FineRow[]) ?? [])
    setMyRestWeeks((restWeekData ?? []).map((r) => r.week_start))
  }, [router])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleLogout() {
    await fetch('/api/member/logout', { method: 'POST' })
    router.push('/')
  }

  const myRest = restStatuses.find((r) => r.member_id === me?.id) ?? null

  function photoCount(memberId: string, weekStart: string) {
    return checkins.filter((c) => c.member_id === memberId && c.week_start === weekStart).length
  }

  // 내 주차별 사진 장수 (현재 checkins + 3개월 정리로 옮겨진 archive_photos)
  const myPhotoCountByWeek = useMemo(() => {
    const map: Record<string, number> = {}
    if (!me) return map
    for (const c of [...checkins, ...archivePhotos]) {
      if (c.member_id !== me.id) continue
      map[c.week_start] = (map[c.week_start] ?? 0) + 1
    }
    return map
  }, [checkins, archivePhotos, me])

  const myFines = useMemo(
    () => Object.fromEntries(fines.map((f) => [f.week_start, f])) as Record<string, FineRow>,
    [fines]
  )

  const weeklyResults = members.map((m) => {
    const rest = restStatuses.find((r) => r.member_id === m.id) ?? null
    const { result, count } = getWeekResult(photoCount(m.id, thisMonday), rest, thisMonday)
    return { nickname: m.name, result: result as WeekResult, count }
  })

  function copySummary() {
    const text = generateSummaryText(thisMonday, weeklyResults)
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!me) return <p className="p-6 text-sm text-neutral-500">로딩 중...</p>

  return (
    <main className="mx-auto max-w-md space-y-6 px-6 py-8">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-neutral-900">안녕하세요, {me.name}님</h1>
          <p className="text-sm text-neutral-500">{formatWeekLabel(thisMonday)}</p>
        </div>
        <button onClick={handleLogout} className="text-xs text-neutral-400">
          로그아웃
        </button>
      </header>

      <CheckinUpload onDone={loadData} />

      <RestToggle
        shortRestWeekStart={myRest?.short_rest_week_start ?? null}
        longRestActive={myRest?.long_rest_active ?? false}
        onChange={loadData}
      />

      <section className="rounded-xl border border-neutral-200 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-neutral-700">{formatWeekLabel(thisMonday)} 현황</h2>
          <button
            onClick={copySummary}
            className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-600"
          >
            {copied ? '복사됨!' : '카톡용 복사'}
          </button>
        </div>
        <ul className="space-y-1.5">
          {weeklyResults.map((r) => (
            <li key={r.nickname} className="flex items-center justify-between text-sm">
              <span className="text-neutral-700">{r.nickname}</span>
              <span
                className={
                  r.result === '성공'
                    ? 'text-emerald-600'
                    : r.result === '휴식'
                      ? 'text-neutral-400'
                      : 'text-red-500'
                }
              >
                {r.result} {r.result !== '휴식' && `(${r.count}장)`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-neutral-200 p-4">
        <WeeklyHistory
          joinedAt={me.created_at}
          photoCountByWeek={myPhotoCountByWeek}
          rest={myRest}
          restWeeks={myRestWeeks}
          fines={myFines}
          onChanged={loadData}
        />
      </section>
    </main>
  )
}
