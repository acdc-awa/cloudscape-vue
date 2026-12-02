export interface CalendarCell {
  date: Date
  key: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
}

export const pad2 = (n: number): string => String(n).padStart(2, '0')

export function parseDateValue(value: string | Date | null | undefined): Date | null {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime())
  }
  const trimmed = value.trim()
  if (!trimmed) return null
  // YYYY-MM-DD 按本地日期解析，避免 new Date('2026-11-29') 按 UTC 解析导致时区偏移一天
  const dateOnly = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)
  if (dateOnly) {
    const y = Number(dateOnly[1])
    const m = Number(dateOnly[2]) - 1
    const d = Number(dateOnly[3])
    const dt = new Date(y, m, d, 0, 0, 0, 0)
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt
    return null
  }
  // YYYY-MM 按本地月份解析
  const monthOnly = trimmed.match(/^(\d{4})[-/](\d{1,2})$/)
  if (monthOnly) {
    const y = Number(monthOnly[1])
    const m = Number(monthOnly[2]) - 1
    const dt = new Date(y, m, 1, 0, 0, 0, 0)
    if (dt.getFullYear() === y && dt.getMonth() === m) return dt
    return null
  }
  // YYYY-MM-DD HH:mm(:ss)? 本地时间
  const localDateTime = trimmed.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/
  )
  if (localDateTime) {
    const y = Number(localDateTime[1])
    const m = Number(localDateTime[2]) - 1
    const d = Number(localDateTime[3])
    const hh = Number(localDateTime[4])
    const mm = Number(localDateTime[5])
    const ss = Number(localDateTime[6] ?? '0')
    const dt = new Date(y, m, d, hh, mm, ss, 0)
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) return dt
    return null
  }
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatWithTokens(date: Date, format: string): string {
  const offset = -date.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const offsetHours = pad2(Math.floor(Math.abs(offset) / 60))
  const offsetMinutes = pad2(Math.abs(offset) % 60)
  return format
    .replace(/YYYY/g, String(date.getFullYear()))
    .replace(/MM/g, pad2(date.getMonth() + 1))
    .replace(/DD/g, pad2(date.getDate()))
    .replace(/HH/g, pad2(date.getHours()))
    .replace(/mm/g, pad2(date.getMinutes()))
    .replace(/ss/g, pad2(date.getSeconds()))
    .replace(/Z/g, `${sign}${offsetHours}:${offsetMinutes}`)
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function toIsoMonth(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

export function toDisplayDateTime(date: Date): string {
  return `${toIsoDate(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 0)
}

export function isSameDay(a: Date | null | undefined, b: Date | null | undefined): boolean {
  if (!a || !b) return false
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function isSameMonth(a: Date | null | undefined, b: Date | null | undefined): boolean {
  if (!a || !b) return false
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const dt = new Date(year, month + delta, 1)
  return { year: dt.getFullYear(), month: dt.getMonth() }
}

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']

export function getWeekdayHeaders(startOfWeek = 1): string[] {
  const start = ((startOfWeek % 7) + 7) % 7
  return Array.from({ length: 7 }, (_, i) => WEEKDAY_LABELS[(start + i) % 7])
}

export function getMonthCalendarGrid(
  year: number,
  month: number,
  startOfWeek = 1,
  padAtStart = false
): CalendarCell[] {
  const firstDay = new Date(year, month, 1)
  const firstWeekday = firstDay.getDay()
  const start = ((startOfWeek % 7) + 7) % 7
  const leading = (firstWeekday - start + 7) % 7
  let extraWeeksBefore = 0
  if (padAtStart) {
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const rowsUsed = Math.ceil((leading + daysInMonth) / 7)
    extraWeeksBefore = Math.max(0, 6 - rowsUsed)
  }
  const gridStart = new Date(year, month, 1 - leading - extraWeeksBefore * 7)
  const today = new Date()

  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i)
    cells.push({
      date: dt,
      key: toIsoDate(dt),
      day: dt.getDate(),
      inCurrentMonth: dt.getFullYear() === year && dt.getMonth() === month,
      isToday: isSameDay(dt, today),
    })
  }
  return cells
}
