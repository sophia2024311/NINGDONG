import { createHmac, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'

// .env.local
//   SESSION_SECRET=아무-랜덤-긴-문자열
//   ADMIN_PASSWORD=모임장만-아는-비밀번호
const SECRET = process.env.SESSION_SECRET!

function sign(value: string) {
  return createHmac('sha256', SECRET).update(value).digest('hex')
}

function safeEqual(a: string, b: string) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

// ---------- 참여자 세션 ----------
const MEMBER_COOKIE = 'mm_member'

export async function setMemberSession(memberId: string) {
  const sig = sign(memberId)
  const cookieStore = await cookies()
  cookieStore.set(MEMBER_COOKIE, `${memberId}.${sig}`, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 180, // 6개월
    path: '/',
  })
}

export async function getMemberSession(): Promise<string | null> {
  const cookieStore = await cookies()
  const raw = cookieStore.get(MEMBER_COOKIE)?.value
  if (!raw) return null
  const [memberId, sig] = raw.split('.')
  if (!memberId || !sig) return null
  if (!safeEqual(sign(memberId), sig)) return null
  return memberId
}

export async function clearMemberSession() {
  const cookieStore = await cookies()
  cookieStore.delete(MEMBER_COOKIE)
}

// ---------- 관리자(마스터) 세션 ----------
const ADMIN_COOKIE = 'mm_admin'

export async function setAdminSession() {
  const sig = sign('admin')
  const cookieStore = await cookies()
  cookieStore.set(ADMIN_COOKIE, sig, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30일
    path: '/',
  })
}

export async function isAdmin(): Promise<boolean> {
  const cookieStore = await cookies()
  const sig = cookieStore.get(ADMIN_COOKIE)?.value
  if (!sig) return false
  return safeEqual(sign('admin'), sig)
}
