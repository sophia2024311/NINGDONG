'use client'

import { useState } from 'react'
import { getMonday, addWeeks, isMondayToday } from '@/lib/week'

type Props = {
  shortRestWeekStart: string | null
  longRestActive: boolean
  onChange: () => void
}

export default function RestToggle({ shortRestWeekStart, longRestActive, onChange }: Props) {
  const [loading, setLoading] = useState(false)
  const thisMonday = getMonday(new Date())
  const nextMonday = addWeeks(thisMonday, 1)
  const isRestingThis = shortRestWeekStart === thisMonday
  const isRestingNext = shortRestWeekStart === nextMonday
  const mondayNow = isMondayToday()

  async function call(body: object) {
    setLoading(true)
    const res = await fetch('/api/rest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setLoading(false)
    if (res.ok) onChange()
    else {
      const data = await res.json()
      alert(data.error ?? '요청에 실패했어요.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-neutral-200 p-4 space-y-3">
        <div>
          <p className="text-sm font-medium text-neutral-700">휴동 (한 주만 쉬기)</p>
          <p className="text-xs text-neutral-400">한 주간 미션/집계에서 제외돼요</p>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-neutral-600">
            이번주 휴동 {!mondayNow && <em className="text-neutral-400">(월요일에만 신청 가능)</em>}
          </span>
          <button
            onClick={() => call({ type: 'short', target: 'this' })}
            disabled={loading || (!mondayNow && !isRestingThis)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition disabled:opacity-40 ${
              isRestingThis ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}
          >
            {isRestingThis ? '신청됨' : '신청'}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-neutral-600">차주 휴동</span>
          <button
            onClick={() => call({ type: 'short', target: 'next' })}
            disabled={loading}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              isRestingNext ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}
          >
            {isRestingNext ? '신청됨' : '신청'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-neutral-700">장기휴동</p>
            <p className="text-xs text-neutral-400">
              언제든 신청 가능, 항상 차주부터 적용돼요.<br />
              사진을 올리면 이번주부터, OFF를 누르면 차주부터 다시 집계돼요.
            </p>
          </div>
          <button
            onClick={() => call({ type: 'long', target: longRestActive ? 'off' : 'on' })}
            disabled={loading}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              longRestActive ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-600'
            }`}
          >
            {longRestActive ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  )
}
