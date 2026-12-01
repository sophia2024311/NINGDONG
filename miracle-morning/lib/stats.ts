import { getMonday, getWeekResult, RestInfo } from './week'

export function getMondaysInRange(start: string, end: string): string[] {
  const mondays: string[] = []
  const cur = new Date(getMonday(new Date(start)))
  const endDate = new Date(end)
  while (cur <= endDate) {
    mondays.push(cur.toISOString().split('T')[0])
    cur.setDate(cur.getDate() + 7)
  }
  return mondays
}

export type MemberPeriodStats = {
  memberId: string
  memberName: string
  totalWeeks: number
  successWeeks: number
  failWeeks: number
  restWeeks: number
  successRate: number
}

/** photoCountByWeek: { [weekStart]: 장수 } */
export function calcMemberPeriodStats(
  memberId: string,
  memberName: string,
  photoCountByWeek: Record<string, number>,
  rest: RestInfo | null,
  periodStart: string,
  periodEnd: string,
  forcedRestWeeks: readonly string[] = []
): MemberPeriodStats {
  const mondays = getMondaysInRange(periodStart, periodEnd)
  let success = 0
  let fail = 0
  let rest_ = 0

  for (const monday of mondays) {
    const { result } = getWeekResult(photoCountByWeek[monday] ?? 0, rest, monday, forcedRestWeeks)
    if (result === '성공') success++
    else if (result === '실패') fail++
    else rest_++
  }

  const counted = success + fail
  const successRate = counted === 0 ? 0 : Math.round((success / counted) * 10000) / 100

  return {
    memberId,
    memberName,
    totalWeeks: mondays.length,
    successWeeks: success,
    failWeeks: fail,
    restWeeks: rest_,
    successRate,
  }
}
