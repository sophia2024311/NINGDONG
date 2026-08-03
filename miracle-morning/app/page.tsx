'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type MemberPublic = { id: string; name: string }

export default function HomePage() {
  const router = useRouter()
  const supabase = createClient()
  const [members, setMembers] = useState<MemberPublic[]>([])
  const [selected, setSelected] = useState<MemberPublic | null>(null)
  const [phone4, setPhone4] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    supabase
      .from('members_public')
      .select('id, name')
      .then(({ data }) => setMembers(data ?? []))
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    setError(null)
    setLoading(true)

    const res = await fetch('/api/member/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId: selected.id, phone_last4: phone4 }),
    })

    setLoading(false)
    if (res.ok) router.push('/dashboard')
    else {
      const data = await res.json()
      setError(data.error ?? '로그인에 실패했어요.')
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1 className="mb-1 text-2xl font-bold text-neutral-900">NINGDONG</h1>
      <p className="mb-8 text-sm text-neutral-500">본인 이름을 선택해주세요</p>

      {!selected ? (
        <div className="grid grid-cols-2 gap-2">
          {members.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelected(m)}
              className="rounded-xl border border-neutral-200 px-4 py-3 text-sm font-medium text-neutral-700 hover:border-neutral-400"
            >
              {m.name}
            </button>
          ))}
          {members.length === 0 && (
            <p className="col-span-2 text-sm text-neutral-400">
              아직 등록된 참여자가 없어요. 모임장에게 등록을 요청해주세요.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={handleLogin} className="space-y-3">
          <p className="text-sm text-neutral-600">
            <strong>{selected.name}</strong>님, 전화번호 뒷 4자리를 입력해주세요
          </p>
          <input
            type="tel"
            inputMode="numeric"
            maxLength={4}
            required
            placeholder="0000"
            value={phone4}
            onChange={(e) => setPhone4(e.target.value.replace(/\D/g, ''))}
            className="w-full rounded-lg border border-neutral-300 px-4 py-2.5 text-center text-lg tracking-widest outline-none focus:border-neutral-900"
          />
          <button
            type="submit"
            disabled={loading || phone4.length !== 4}
            className="w-full rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
          >
            확인
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(null)
              setPhone4('')
              setError(null)
            }}
            className="w-full text-sm text-neutral-400"
          >
            다른 이름 선택
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      )}

      <a href="/admin" className="mt-10 text-center text-xs text-neutral-300">
        모임장이신가요?
      </a>
    </main>
  )
}
