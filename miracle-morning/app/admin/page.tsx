'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import WeeklyHistory, { FineRow } from '@/components/WeeklyHistory'
import { getMonday, addWeeks, getWeekResult, generateSummaryText, formatWeekLabel, WeekResult, RestInfo } from '@/lib/week'
type Member = { id: string; name: string; phone_last4: string; is_active: boolean; created_at: string }
type Checkin = { member_id: string; week_start: string }
type RestStatus = RestInfo & { member_id: string }
type WeekPhoto = {
  id: string
  member_name: string
  photo_url: string
  storage_path: string | null
  source: 'live' | 'archive'
}
export default function AdminPage() {
  const supabase = createClient()
  const [loggedIn, setLoggedIn] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true) // 최초 인증 확인 중인지 여부 (로그인 화면 깜빡임 방지)
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState<string | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [name, setName] = useState('')
  const [phone4, setPhone4] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false) // 등록 버튼 중복 클릭 방지
  // 이름/전화번호 인라인 수정
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone4, setEditPhone4] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [editSubmitting, setEditSubmitting] = useState(false)
  // 휴동(휴식) 관리 패널
  const [restEditingMemberId, setRestEditingMemberId] = useState<string | null>(null)
  const [longRestFrom, setLongRestFrom] = useState('')
  const [longRestTo, setLongRestTo] = useState('')
  const [checkins, setCheckins] = useState<Checkin[]>([])
  const [restStatuses, setRestStatuses] = useState<RestStatus[]>([])
  const [archivePhotos, setArchivePhotos] = useState<Checkin[]>([])
  const [fines, setFines] = useState<FineRow[]>([])
  const [restWeekRows, setRestWeekRows] = useState<{ member_id: string; week_start: string }[]>([])
  const [weekOffset, setWeekOffset] = useState(0) // 0 = 이번주, 음수 = 지난주들
  const [copied, setCopied] = useState(false)
  const [showPhotos, setShowPhotos] = useState(false)
  const [weekPhotos, setWeekPhotos] = useState<WeekPhoto[]>([])
  const [loadingPhotos, setLoadingPhotos] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const thisMonday = getMonday(new Date())
  const viewedWeek = addWeeks(thisMonday, weekOffset)
  async function loadMembers() {
    try {
      const res = await fetch('/api/admin/members')
      if (res.ok) {
        const data = await res.json()
        setMembers(data.members)
        setLoggedIn(true)
      } else {
        setLoggedIn(false)
      }
    } catch {
      setLoggedIn(false)
    } finally {
      setCheckingAuth(false) // 성공하든 실패하든 인증 확인은 끝난 상태
    }
  }
  async function loadWeeklyData() {
    const [{ data: checkinData }, { data: restData }, { data: archiveData }, { data: fineData }, { data: restWeekData }] = await Promise.all([
      supabase.from('checkins').select('member_id, week_start'),
      supabase
        .from('rest_status')
        .select('member_id, short_rest_week_start, long_rest_active, long_rest_effective_from, long_rest_resume_from'),
      supabase.from('archive_photos').select('member_id, week_start'),
      supabase.from('week_fines').select('member_id, week_start, paid, marked_by'),
      supabase.from('rest_weeks').select('member_id, week_start'),
    ])
    setCheckins(checkinData ?? [])
    setRestStatuses((restData as RestStatus[]) ?? [])
    setArchivePhotos(archiveData ?? [])
    setFines((fineData as FineRow[]) ?? [])
    setRestWeekRows(restWeekData ?? [])
  }
  useEffect(() => {
    loadMembers()
    loadWeeklyData()
  }, [])
  async function loadWeekPhotos() {
    setLoadingPhotos(true)
    const nameById = new Map(members.map((m) => [m.id, m.name]))
    const [{ data: liveRows }, { data: archivedRows }] = await Promise.all([
      supabase.from('checkins').select('id, member_id, photo_url, storage_path').eq('week_start', viewedWeek),
      supabase.from('archive_photos').select('id, member_name, photo_url, storage_path').eq('week_start', viewedWeek),
    ])
    const fromLive: WeekPhoto[] = (liveRows ?? []).map((r) => ({
      id: r.id,
      member_name: nameById.get(r.member_id) ?? '알 수 없음',
      photo_url: r.photo_url,
      storage_path: r.storage_path ?? null,
      source: 'live',
    }))
    const fromArchive: WeekPhoto[] = (archivedRows ?? []).map((r) => ({
      id: r.id,
      member_name: r.member_name,
      photo_url: r.photo_url,
      storage_path: r.storage_path ?? null,
      source: 'archive',
    }))
    setWeekPhotos([...fromLive, ...fromArchive])
    setLoadingPhotos(false)
  }
  useEffect(() => {
    if (showPhotos) loadWeekPhotos()
  }, [showPhotos, viewedWeek])
  async function handleDeletePhoto(photo: WeekPhoto) {
    if (!confirm('이 사진을 삭제할까요? 되돌릴 수 없어요.')) return
    setDeletingPhotoId(photo.id)
    try {
      const res = await fetch('/api/admin/checkin-photo', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: photo.id, source: photo.source, storage_path: photo.storage_path }),
      })
      if (res.ok) {
        setWeekPhotos((prev) => prev.filter((p) => p.id !== photo.id))
        loadWeeklyData() // 성공/실패 집계도 함께 갱신
      } else {
        const data = await res.json()
        alert(data.error ?? '삭제에 실패했어요.')
      }
    } finally {
      setDeletingPhotoId(null)
    }
  }
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoginError(null)
    // 비밀번호가 비어있으면 아예 요청을 보내지 않도록 차단
    if (!password || password.trim() === '') {
      setLoginError('비밀번호를 입력해주세요.')
      return
    }
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    if (res.ok) {
      await loadMembers()
    } else {
      const data = await res.json()
      setLoginError(data.error ?? '로그인 실패')
    }
  }
  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return // 이미 처리 중이면 재클릭 무시
    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch('/api/admin/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone_last4: phone4 }),
      })
      if (res.ok) {
        setName('')
        setPhone4('')
        loadMembers()
      } else {
        const data = await res.json()
        setFormError(data.error ?? '등록 실패')
      }
    } finally {
      setSubmitting(false)
    }
  }
  async function handleDeactivate(memberId: string) {
    if (!confirm('이 참여자를 비활성화할까요? (기록은 보존돼요)')) return
    await fetch('/api/admin/members', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId }),
    })
    loadMembers()
  }
  async function handleReactivate(memberId: string) {
    await fetch('/api/admin/members', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId, is_active: true }),
    })
    loadMembers()
  }
  function startEdit(m: Member) {
    setEditingMemberId(m.id)
    setEditName(m.name)
    setEditPhone4(m.phone_last4)
    setEditError(null)
  }
  function cancelEdit() {
    setEditingMemberId(null)
    setEditError(null)
  }
  async function saveEdit(memberId: string) {
    setEditSubmitting(true)
    setEditError(null)
    try {
      const res = await fetch('/api/admin/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, name: editName, phone_last4: editPhone4 }),
      })
      if (res.ok) {
        setEditingMemberId(null)
        loadMembers()
      } else {
        const data = await res.json()
        setEditError(data.error ?? '수정 실패')
      }
    } finally {
      setEditSubmitting(false)
    }
  }
  async function updateRestStatus(
    memberId: string,
    overrides: Partial<{
      short_rest_week_start: string | null
      long_rest_active: boolean
      long_rest_effective_from: string | null
      long_rest_resume_from: string | null
    }>
  ) {
    const current = restStatuses.find((r) => r.member_id === memberId)
    const res = await fetch('/api/admin/rest-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId,
        short_rest_week_start: current?.short_rest_week_start ?? null,
        long_rest_active: current?.long_rest_active ?? false,
        long_rest_effective_from: current?.long_rest_effective_from ?? null,
        long_rest_resume_from: current?.long_rest_resume_from ?? null,
        ...overrides,
      }),
    })
    if (res.ok) loadWeeklyData()
  }
  function toggleShortRest(memberId: string, currentlyResting: boolean) {
    updateRestStatus(memberId, { short_rest_week_start: currentlyResting ? null : thisMonday })
  }
  function startLongRest(memberId: string) {
    if (!longRestFrom) return
    updateRestStatus(memberId, {
      long_rest_active: true,
      long_rest_effective_from: longRestFrom,
      long_rest_resume_from: longRestTo || null,
    })
    setLongRestFrom('')
    setLongRestTo('')
  }
  function clearLongRest(memberId: string) {
    updateRestStatus(memberId, {
      long_rest_active: false,
      long_rest_effective_from: null,
      long_rest_resume_from: null,
    })
  }
  function photoCount(memberId: string, weekStart: string) {
    return checkins.filter((c) => c.member_id === memberId && c.week_start === weekStart).length
  }
  // 참여자별 주차별 사진 장수 / 벌금 기록 (주차별 기록 패널용)
  function photoCountMapFor(memberId: string) {
    const map: Record<string, number> = {}
    for (const c of [...checkins, ...archivePhotos]) {
      if (c.member_id !== memberId) continue
      map[c.week_start] = (map[c.week_start] ?? 0) + 1
    }
    return map
  }
  function restWeeksFor(memberId: string) {
    return restWeekRows.filter((r) => r.member_id === memberId).map((r) => r.week_start)
  }
  function finesMapFor(memberId: string) {
    return Object.fromEntries(
      fines.filter((f) => f.member_id === memberId).map((f) => [f.week_start, f])
    ) as Record<string, FineRow>
  }

  const weeklyResults = members
    .filter((m) => m.is_active)
    .map((m) => {
      const rest = restStatuses.find((r) => r.member_id === m.id) ?? null
      const { result, count } = getWeekResult(photoCount(m.id, viewedWeek), rest, viewedWeek, restWeeksFor(m.id))
      return { id: m.id, nickname: m.name, result: result as WeekResult, count }
    })
  function copyWeek() {
    const text = generateSummaryText(viewedWeek, weeklyResults)
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  // 인증 확인 중에는 로그인 폼도, 대시보드도 보여주지 않아 깜빡임을 방지
  if (checkingAuth) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center px-6">
        <p className="text-sm text-neutral-400">확인 중...</p>
      </main>
    )
  }
  if (!loggedIn) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
        <h1 className="mb-8 text-xl font-bold text-neutral-900">모임장 로그인</h1>
        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="password"
            placeholder="비밀번호"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-4 py-2.5 text-sm outline-none focus:border-neutral-900"
          />
          <button 
            type="submit"
            disabled={!password || password.trim() === ''}
            className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-30"
          >
            로그인
          </button>
          {loginError && <p className="text-sm text-red-600">{loginError}</p>}
        </form>
      </main>
    )
  }
  return (
    <main className="mx-auto max-w-md space-y-6 px-6 py-8">
      <h1 className="text-xl font-bold text-neutral-900">모임장 대시보드</h1>
      <section className="rounded-xl border border-neutral-200 p-4">
        <div className="mb-3 flex items-center justify-between">
          <button
            onClick={() => setWeekOffset((v) => v - 1)}
            className="rounded-full bg-neutral-100 px-2.5 py-1 text-sm text-neutral-600"
          >
            ← 이전주
          </button>
          <p className="text-sm font-medium text-neutral-700">{formatWeekLabel(viewedWeek)}</p>
          <button
            onClick={() => setWeekOffset((v) => Math.min(0, v + 1))}
            disabled={weekOffset >= 0}
            className="rounded-full bg-neutral-100 px-2.5 py-1 text-sm text-neutral-600 disabled:opacity-30"
          >
            다음주 →
          </button>
        </div>
        <ul className="space-y-1.5">
          {weeklyResults.map((r) => (
            <li key={r.id} className="flex items-center justify-between text-sm">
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
                {r.result} {r.result !== '휴식' && `(${r.count}번)`}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <button
            onClick={copyWeek}
            className="flex-1 rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-700"
          >
            {copied ? '복사됨!' : '이 주차 카톡용 복사'}
          </button>
          <button
            onClick={() => setShowPhotos((v) => !v)}
            className="flex-1 rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-700"
          >
            {showPhotos ? '사진 닫기' : '사진 보기'}
          </button>
        </div>
        {showPhotos && (
          <div className="mt-3 border-t border-neutral-100 pt-3">
            {loadingPhotos ? (
              <p className="text-xs text-neutral-400">불러오는 중...</p>
            ) : weekPhotos.length === 0 ? (
              <p className="text-xs text-neutral-400">이 주차에 올라온 사진이 없어요.</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {weekPhotos.map((p) => (
                  <div key={p.id} className="relative">
                    <a href={p.photo_url} target="_blank" rel="noreferrer" className="relative block">
                      <img
                        src={p.photo_url}
                        alt={p.member_name}
                        className="aspect-square w-full rounded-md object-cover"
                      />
                      <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[10px] text-white">
                        {p.member_name}
                      </span>
                    </a>
                    <button
                      onClick={() => handleDeletePhoto(p)}
                      disabled={deletingPhotoId === p.id}
                      className="absolute right-0.5 top-0.5 rounded-full bg-red-600/90 px-1.5 py-0.5 text-[10px] font-medium text-white disabled:opacity-50"
                    >
                      {deletingPhotoId === p.id ? '삭제 중' : '삭제'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      <form onSubmit={handleAddMember} className="rounded-xl border border-neutral-200 p-4 space-y-3">
        <p className="text-sm font-medium text-neutral-700">새 참여자 등록</p>
        <input
          placeholder="이름 (예: 김철수)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900"
        />
        <input
          placeholder="전화번호 뒷 4자리"
          inputMode="numeric"
          maxLength={4}
          value={phone4}
          onChange={(e) => setPhone4(e.target.value.replace(/\D/g, ''))}
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900"
        />
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting ? '등록 중...' : '등록'}
        </button>
        {formError && <p className="text-sm text-red-600">{formError}</p>}
      </form>
      <section className="space-y-2">
        <p className="text-sm font-medium text-neutral-700">
          참여자 목록 ({members.filter((m) => m.is_active).length}명)
        </p>
        {members.map((m) => {
          const rest = restStatuses.find((r) => r.member_id === m.id) ?? null
          const isEditing = editingMemberId === m.id
          const isRestEditing = restEditingMemberId === m.id
          const isShortResting = rest?.short_rest_week_start === thisMonday
          return (
            <div
              key={m.id}
              className={`rounded-lg border border-neutral-200 px-4 py-2.5 ${!m.is_active ? 'opacity-40' : ''}`}
            >
              {isEditing ? (
                <div className="space-y-2">
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="이름"
                    className="w-full rounded border border-neutral-300 px-2 py-1.5 text-sm outline-none focus:border-neutral-900"
                  />
                  <input
                    value={editPhone4}
                    onChange={(e) => setEditPhone4(e.target.value.replace(/\D/g, ''))}
                    maxLength={4}
                    inputMode="numeric"
                    placeholder="전화번호 뒷 4자리"
                    className="w-full rounded border border-neutral-300 px-2 py-1.5 text-sm outline-none focus:border-neutral-900"
                  />
                  {editError && <p className="text-xs text-red-600">{editError}</p>}
                  <div className="flex gap-2">
                    <button
                      onClick={() => saveEdit(m.id)}
                      disabled={editSubmitting}
                      className="flex-1 rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {editSubmitting ? '저장 중...' : '저장'}
                    </button>
                    <button
                      onClick={cancelEdit}
                      className="flex-1 rounded bg-neutral-100 px-3 py-1.5 text-xs font-medium text-neutral-700"
                    >
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-neutral-700">
                    {m.name} <span className="text-neutral-400">({m.phone_last4})</span>
                    {isShortResting && (
                      <span className="ml-1.5 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500">
                        이번주 휴식
                      </span>
                    )}
                    {rest?.long_rest_active && (
                      <span className="ml-1.5 rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] text-neutral-500">
                        장기휴식
                      </span>
                    )}
                  </span>
                  {m.is_active ? (
                    <div className="flex items-center gap-2.5">
                      <button onClick={() => startEdit(m)} className="text-xs text-neutral-500">
                        수정
                      </button>
                      <button
                        onClick={() => setRestEditingMemberId(isRestEditing ? null : m.id)}
                        className="text-xs text-neutral-500"
                      >
                        휴동
                      </button>
                      <button onClick={() => handleDeactivate(m.id)} className="text-xs text-red-500">
                        비활성화
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => handleReactivate(m.id)} className="text-xs text-emerald-600">
                      다시 활성화
                    </button>
                  )}
                </div>
              )}
              {m.is_active && !isEditing && (
                <WeeklyHistory
                  memberId={m.id}
                  joinedAt={m.created_at}
                  photoCountByWeek={photoCountMapFor(m.id)}
                  rest={rest}
                  restWeeks={restWeeksFor(m.id)}
                  fines={finesMapFor(m.id)}
                  onChanged={loadWeeklyData}
                />
              )}
              {isRestEditing && !isEditing && (
                <div className="mt-3 space-y-3 border-t border-neutral-100 pt-3">
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-neutral-600">단기 휴식 (이번 주만)</p>
                    <button
                      onClick={() => toggleShortRest(m.id, isShortResting)}
                      className="rounded bg-neutral-100 px-3 py-1.5 text-xs text-neutral-700"
                    >
                      {isShortResting ? '이번주 휴식 해제' : '이번주 휴식으로 설정'}
                    </button>
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-neutral-600">장기 휴식</p>
                    {rest?.long_rest_active ? (
                      <div className="space-y-1.5">
                        <p className="text-xs text-neutral-500">
                          {rest.long_rest_effective_from} 부터
                          {rest.long_rest_resume_from ? ` ${rest.long_rest_resume_from} 전까지` : ' (복귀일 미정)'}
                        </p>
                        <button
                          onClick={() => clearLongRest(m.id)}
                          className="rounded bg-neutral-100 px-3 py-1.5 text-xs text-neutral-700"
                        >
                          장기휴식 해제
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] text-neutral-400">시작일</label>
                        <input
                          type="date"
                          value={longRestFrom}
                          onChange={(e) => setLongRestFrom(e.target.value)}
                          className="w-full rounded border border-neutral-300 px-2 py-1 text-xs outline-none focus:border-neutral-900"
                        />
                        <label className="block text-[11px] text-neutral-400">복귀일 (선택)</label>
                        <input
                          type="date"
                          value={longRestTo}
                          onChange={(e) => setLongRestTo(e.target.value)}
                          className="w-full rounded border border-neutral-300 px-2 py-1 text-xs outline-none focus:border-neutral-900"
                        />
                        <button
                          onClick={() => startLongRest(m.id)}
                          disabled={!longRestFrom}
                          className="w-full rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                        >
                          장기휴식 시작
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </section>
    </main>
  )
}
