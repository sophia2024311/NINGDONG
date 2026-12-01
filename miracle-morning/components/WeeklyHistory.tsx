'use client'

import { useMemo, useState } from 'react'
import { addWeeks, formatWeekLabel, getMonday, getWeekResult, RestInfo } from '@/lib/week'

export type FineRow = {
  member_id: string
  week_start: string
  paid: boolean
  marked_by: 'member' | 'admin' | null
}

type Props = {
  /** 관리자 페이지에서만 전달 (본인 페이지에서는 생략 → 로그인한 본인 기록으로 처리) */
  memberId?: string
  /** members.created_at — 이 주차부터 기록을 보여줘요 */
  joinedAt?: string | null
  /** { [week_start]: 사진 장수 } (checkins + archive_photos 합산) */
  photoCountByWeek: Record<string, number>
  rest: RestInfo | null
  /** 관리자가 휴식으로 지정한 주차 목록 (rest_weeks) */
  restWeeks?: string[]
  /** { [week_start]: 벌금 기록 } */
  fines: Record<string, FineRow>
  /** 입금 체크 후 부모가 데이터를 다시 불러오도록 */
  onChanged: () => void
}

type Row = {
  weekStart: string
  status: '성공' | '실패' | '휴식' | '진행중'
  count: number
  paid: boolean
  markedBy: 'member' | 'admin' | null
  forcedRest: boolean // 관리자가 휴식으로 지정한 주차인지
}

export default function WeeklyHistory({
  memberId,
  joinedAt,
  photoCountByWeek,
  rest,
  restWeeks = [],
  fines,
  onChanged,
}: Props) {
  const isAdminMode = !!memberId // memberId가 넘어오는 건 관리자 페이지뿐
  const [open, setOpen] = useState(false) // 기본은 접힌 상태
  const [busyWeek, setBusyWeek] = useState<string | null>(null)
  const thisMonday = getMonday(new Date())

  const rows: Row[] = useMemo(() => {
    // 시작 주차: 가입한 주 (그 전에 올린 사진이 있으면 그 주부터)
    const earliestPhotoWeek = Object.keys(photoCountByWeek).sort()[0]
    let start = joinedAt ? getMonday(new Date(joinedAt)) : thisMonday
    if (earliestPhotoWeek && earliestPhotoWeek < start) start = earliestPhotoWeek

    const out: Row[] = []
    for (let w = thisMonday; w >= start; w = addWeeks(w, -1)) {
      const { result, count } = getWeekResult(photoCountByWeek[w] ?? 0, rest, w, restWeeks)
      // 이번주는 아직 끝나지 않았으니 '실패'가 아니라 '진행중'으로 표시
      const status = w === thisMonday && result === '실패' ? '진행중' : result
      const fine = fines[w]
      out.push({
        weekStart: w,
        status,
        count,
        paid: fine?.paid ?? false,
        markedBy: fine?.marked_by ?? null,
        forcedRest: restWeeks.includes(w),
      })
    }
    return out
  }, [photoCountByWeek, rest, restWeeks, fines, joinedAt, thisMonday])

  const unpaidCount = rows.filter((r) => r.status === '실패' && !r.paid).length

  async function togglePaid(weekStart: string, nextPaid: boolean) {
    setBusyWeek(weekStart)
    try {
      const res = await fetch('/api/fines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, weekStart, paid: nextPaid }),
      })
      if (res.ok) {
        onChanged()
      } else {
        const data = await res.json().catch(() => ({}))
        alert(data.error ?? '저장에 실패했어요.')
      }
    } finally {
      setBusyWeek(null)
    }
  }

  async function setRestWeek(weekStart: string, nextRest: boolean) {
    if (!memberId) return
    const label = formatWeekLabel(weekStart).split(' (')[0]
    const msg = nextRest
      ? `${label}을 휴식으로 변경할까요?`
      : `${label}의 휴식 지정을 해제할까요? (다시 실패로 집계될 수 있어요)`
    if (!confirm(msg)) return
    setBusyWeek(weekStart)
    try {
      const res = await fetch('/api/admin/rest-weeks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, weekStart, rest: nextRest }),
      })
      if (res.ok) {
        onChanged()
      } else {
        const data = await res.json().catch(() => ({}))
        alert(data.error ?? '저장에 실패했어요.')
      }
    } finally {
      setBusyWeek(null)
    }
  }

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-xs text-neutral-500"
        aria-expanded={open}
      >
        <span>주차별 기록 {open ? '▲' : '▼'}</span>
        {unpaidCount > 0 && (
          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-500">
            벌금 미입금 {unpaidCount}주
          </span>
        )}
      </button>

      {open && (
        <ul className="mt-2 max-h-72 space-y-1.5 overflow-y-auto border-t border-neutral-100 pt-2">
          {rows.map((r) => (
            <li key={r.weekStart} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-neutral-600">{formatWeekLabel(r.weekStart)}</span>

              <span className="flex shrink-0 items-center gap-2">
                <span
                  className={
                    r.status === '성공'
                      ? 'text-emerald-600'
                      : r.status === '실패'
                        ? 'text-red-500'
                        : 'text-neutral-400'
                  }
                >
                  {r.status}
                  {(r.status === '성공' || r.status === '실패' || r.status === '진행중') &&
                    ` (${r.count}장)`}
                </span>

                {isAdminMode && r.status === '실패' && r.weekStart !== thisMonday && (
                  <button
                    onClick={() => setRestWeek(r.weekStart, true)}
                    disabled={busyWeek === r.weekStart}
                    className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500 disabled:opacity-40"
                  >
                    휴식으로 변경
                  </button>
                )}

                {isAdminMode && r.status === '휴식' && r.forcedRest && (
                  <button
                    onClick={() => setRestWeek(r.weekStart, false)}
                    disabled={busyWeek === r.weekStart}
                    className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] text-neutral-500 disabled:opacity-40"
                  >
                    휴식 해제
                  </button>
                )}

                {r.status === '실패' && r.paid && r.markedBy && (
                  <span className="text-[10px] text-neutral-400">
                    {r.markedBy === 'admin' ? '관리자 확인' : '본인 체크'}
                  </span>
                )}

                {r.status === '실패' && (
                  <button
                    onClick={() => togglePaid(r.weekStart, !r.paid)}
                    disabled={busyWeek === r.weekStart}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition disabled:opacity-40 ${
                      r.paid ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-600'
                    }`}
                  >
                    {r.paid ? '입금완료' : '미입금'}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
