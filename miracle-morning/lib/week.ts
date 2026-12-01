// 주차 계산 + 성공/실패/휴식 판정 로직 v3
// - 인증: 주 1회 업로드, 사진 3장 이상이면 성공
// - 휴동: short_rest_week_start (해당 주 월요일)와 일치하면 그 주는 휴식
// - 장기휴동: long_rest_effective_from ~ long_rest_resume_from 구간에 속하면 휴식

export type RestInfo = {
  short_rest_week_start: string | null
  long_rest_active: boolean
  long_rest_effective_from: string | null
  long_rest_resume_from: string | null
}

export type WeekResult = '성공' | '실패' | '휴식'

/** Date 객체를 로컬 기준 'YYYY-MM-DD' 문자열로 변환 (toISOString은 UTC 변환 과정에서
 *  한국 시간(KST, UTC+9) 기준 날짜와 하루 어긋날 수 있어 사용하지 않는다) */
function toLocalDateString(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 주어진 날짜가 속한 주의 월요일 날짜를 'YYYY-MM-DD'로 반환 */
export function getMonday(date: Date): string {
  const d = new Date(date)
  const day = d.getDay() // 0=일 ... 6=토
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return toLocalDateString(d)
}

export function addWeeks(weekStart: string, n: number): string {
  const d = new Date(weekStart)
  d.setDate(d.getDate() + 7 * n)
  return toLocalDateString(d)
}

/** 오늘이 월요일인지 (이번주 휴동 신청 가능 여부 체크용) */
export function isMondayToday(date: Date = new Date()): boolean {
  return date.getDay() === 1
}

function isLongResting(rest: RestInfo | null, weekStart: string): boolean {
  if (!rest?.long_rest_effective_from) return false
  if (weekStart < rest.long_rest_effective_from) return false
  if (rest.long_rest_resume_from && weekStart >= rest.long_rest_resume_from) return false
  return true
}

/** 특정 주의 성공/실패/휴식 판정. photoCount = 그 주에 올린 사진 장수 */
export function getWeekResult(
  photoCount: number,
  rest: RestInfo | null,
  weekStart: string,
  forcedRestWeeks: readonly string[] = [] // 관리자가 휴식으로 지정한 주차(rest_weeks)
): { result: WeekResult; count: number } {
  // 사진이 성공 기준(3장) 이상이면 휴식 설정을 무시하고 자동으로 성공 처리
  if (photoCount >= 3) {
    return { result: '성공', count: photoCount }
  }
  if (forcedRestWeeks.includes(weekStart)) {
    return { result: '휴식', count: 0 }
  }
  if (rest?.short_rest_week_start === weekStart) {
    return { result: '휴식', count: 0 }
  }
  if (isLongResting(rest, weekStart)) {
    return { result: '휴식', count: 0 }
  }
  return { result: '실패', count: photoCount }
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']

/** "8월 1주차 (7/28 월~8/1 금)" 형태의 라벨. 그 주 월~금 구간을 강조 */
export function formatWeekLabel(weekStart: string): string {
  const monday = new Date(weekStart)
  const friday = new Date(monday)
  friday.setDate(monday.getDate() + 4)

  const firstOfMonth = new Date(monday.getFullYear(), monday.getMonth(), 1)
  const firstMonday = new Date(firstOfMonth)
  while (firstMonday.getDay() !== 1) firstMonday.setDate(firstMonday.getDate() + 1)
  // 월 시작 전에 이미 월요일이 아니면(1일이 화~일이면), 그 전주도 1주차로 셈
  if (firstOfMonth.getDay() !== 1 && firstOfMonth.getDay() !== 0) {
    firstMonday.setDate(firstMonday.getDate() - 7)
  }
  const weekNum = Math.round((monday.getTime() - firstMonday.getTime()) / (7 * 86400000)) + 1

  const fmt = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`
  return `${monday.getMonth() + 1}월 ${weekNum}주차 (${fmt(monday)} ${DAY_NAMES[monday.getDay()]}~${fmt(friday)} ${DAY_NAMES[friday.getDay()]})`
}

export function generateSummaryText(
  weekStart: string,
  members: { nickname: string; result: WeekResult; count: number }[]
): string {
  const lines = [`📊 미라클모닝 주간 집계 - ${formatWeekLabel(weekStart)}`, '']

  const success = members.filter((m) => m.result === '성공')
  const fail = members.filter((m) => m.result === '실패')
  const rest = members.filter((m) => m.result === '휴식')

  lines.push(`✅ 성공 (${success.length}명)`)
  success.forEach((m) => lines.push(`  - ${m.nickname} (${m.count}장)`))

  lines.push('', `❌ 실패 (${fail.length}명)`)
  fail.forEach((m) => lines.push(`  - ${m.nickname} (${m.count}장)`))

  if (rest.length > 0) {
    lines.push('', `😴 휴식 (${rest.length}명)`)
    rest.forEach((m) => lines.push(`  - ${m.nickname}`))
  }

  return lines.join('\n')
}
