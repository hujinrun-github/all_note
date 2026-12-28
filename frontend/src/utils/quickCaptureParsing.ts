import type { RecurrenceType, TimingType } from '../api/taskDomain'

/**
 * Tier-1 deterministic parser for the quick capture box.
 *
 * The parser is intentionally rule-based and synchronous: it recognises common
 * Chinese date/time/recurrence expressions, `#项目` tags and `!` priority
 * markers without any network access. Anything it cannot parse confidently is
 * left in the title so the user can still fall back to the structured form.
 */

export interface QuickCaptureSchedulePatch {
  recurrenceType: RecurrenceType
  weeklyDays?: number[]
  /** Weekly/monthly repeat interval; only meaningful when > 1. */
  interval?: number
  timingType?: TimingType
  startsOn?: string
  startTime?: string
  endTime?: string
}

export interface QuickCaptureParseResult {
  /** Title with recognised tokens removed; never empty when input is not empty. */
  title: string
  projectID: string | null
  /** Null when no priority marker was found; caller decides the default. */
  priority: number | null
  schedule: QuickCaptureSchedulePatch | null
  /** True when the text contains expressions the parser cannot resolve. */
  ambiguous: boolean
}

export interface QuickCaptureParseOptions {
  projects?: Array<{ id: string; name: string }>
  /** Injection point for deterministic tests; defaults to the current date. */
  today?: Date
}

const WEEKDAY_VALUES: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 0,
  天: 0,
}

const CN_CLOCK_DIGITS: Record<string, number> = {
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
}

const RECURRENCE_DAILY = /每天|每日/g
const RECURRENCE_BIWEEKLY = /每(?:两|2)个?(?:周|星期)|隔周|隔一周/g
const RECURRENCE_WORKDAYS = /每(?:个)?工作日/g
const RECURRENCE_WEEKENDS = /每(?:个)?周末/g
const RECURRENCE_MONTHLY = /每月(?:的)?([0-9]{1,2})[号日]?/g
const RECURRENCE_MONTHLY_BARE = /每月/g
const RECURRENCE_WEEKLY = /每(?:个)?(?:周|星期)?([一二三四五六日天]{1,})/g
const RECURRENCE_WEEKLY_BARE = /每(?:个)?(?:周|星期)(?![一二三四五六日天])/g
const NEXT_WEEK_DAY = /下(?:个)?(?:周|星期)([一二三四五六日天])/g
const PLAIN_WEEK_DAY = /(?:周|星期)([一二三四五六日天])/g
const RELATIVE_DAY = /大后天|后天|后日|明天|明日|今天|今日/g
const MONTH_DAY = /([0-9]{1,2})月([0-9]{1,2})[号日]/g
const CLOCK =
  /(上午|早上|早晨|中午|下午|晚上|傍晚)?\s*([0-9]{1,2}|[一二三四五六七八九十两]+)点(?:半|([0-9]{1,2})分)?/g
const TAG = /#[^\s#，。！？、,；;：:]+/g
const LEADING_PRIORITY = /^[!！]+\s*/
const TRAILING_PRIORITY = /\s*[!！]+$/

const WORKDAY_VALUES = [1, 2, 3, 4, 5]
const WEEKEND_VALUES = [0, 6]

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatDate(value: Date): string {
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base)
  next.setDate(next.getDate() + days)
  return next
}

function startOfLocalDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

/** Converts the JS weekday convention (0 = Sunday … 6 = Saturday) into a
 *  Monday-anchored offset (Monday = 0 … Sunday = 6). */
function daysFromMonday(value: number): number {
  return (value + 6) % 7
}

function daysFromThisMonday(value: Date): number {
  return (value.getDay() + 6) % 7
}

function parseClockNumber(raw: string): number | null {
  if (/^[0-9]{1,2}$/.test(raw)) {
    const numeric = Number(raw)
    return numeric >= 0 && numeric <= 23 ? numeric : null
  }
  if (raw === '十') return 10
  if (raw === '十一') return 11
  if (raw === '十二') return 12
  if (raw.length === 1) return CN_CLOCK_DIGITS[raw] ?? null
  return null
}

function parseClockMinutes(raw: string | undefined): number | null {
  if (raw === undefined) return null
  if (!/^[0-9]{1,2}$/.test(raw)) return null
  const numeric = Number(raw)
  return numeric >= 0 && numeric <= 59 ? numeric : null
}

function minutesToTime(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440
  return `${pad(Math.floor(normalized / 60))}:${pad(normalized % 60)}`
}

interface MutableState {
  today: Date
  startsOn?: string
  startTime?: string
  endTime?: string
  recurrenceType: RecurrenceType
  weeklyDays: number[]
  interval: number
  hasDate: boolean
  hasTime: boolean
  hasRecurrence: boolean
  ambiguous: boolean
}

function mergeWeekdayDays(state: MutableState, values: number[]) {
  for (const value of values) {
    if (!state.weeklyDays.includes(value)) state.weeklyDays.push(value)
  }
  state.weeklyDays.sort((a, b) => a - b)
}

function applyNextWeekDate(state: MutableState, weekday: number) {
  const nextMonday = addDays(
    startOfLocalDay(state.today),
    7 - daysFromThisMonday(state.today)
  )
  state.startsOn = formatDate(addDays(nextMonday, daysFromMonday(weekday)))
  state.hasDate = true
}

function applyThisWeekDate(state: MutableState, weekday: number) {
  const offset = daysFromThisMonday(state.today)
  let diff = daysFromMonday(weekday) - offset
  if (diff < 0) diff += 7
  state.startsOn = formatDate(addDays(startOfLocalDay(state.today), diff))
  state.hasDate = true
}

function applyMonthDayDate(state: MutableState, day: number) {
  const today = startOfLocalDay(state.today)
  const clamp = (year: number, month: number) => {
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    return new Date(year, month, Math.min(day, daysInMonth))
  }
  let candidate = clamp(today.getFullYear(), today.getMonth())
  if (formatDate(candidate) < formatDate(today)) {
    candidate = clamp(
      today.getMonth() === 11 ? today.getFullYear() + 1 : today.getFullYear(),
      today.getMonth() === 11 ? 0 : today.getMonth() + 1
    )
  }
  state.startsOn = formatDate(candidate)
  state.hasDate = true
}

function applyMonthDayText(state: MutableState, raw: string) {
  const day = Number(raw)
  if (day >= 1 && day <= 31) applyMonthDayDate(state, day)
  else state.ambiguous = true
}

function applyRelativeDay(state: MutableState, token: string) {
  const offsets: Record<string, number> = {
    今天: 0,
    今日: 0,
    明天: 1,
    明日: 1,
    后天: 2,
    后日: 2,
    大后天: 3,
  }
  state.startsOn = formatDate(addDays(startOfLocalDay(state.today), offsets[token]))
  state.hasDate = true
}

function applyRecurrenceTokens(state: MutableState, text: string): string {
  let working = text
  const takeFirst = (pattern: RegExp, apply: (match: RegExpExecArray) => void) => {
    pattern.lastIndex = 0
    const match = pattern.exec(working)
    if (!match) return
    working = working.slice(0, match.index) + working.slice(match.index + match[0].length)
    apply(match)
    state.hasRecurrence = true
  }

  takeFirst(RECURRENCE_BIWEEKLY, () => {
    if (state.recurrenceType === 'none') {
      state.recurrenceType = 'weekly'
      state.interval = 2
    }
  })
  takeFirst(RECURRENCE_WORKDAYS, () => {
    if (state.recurrenceType === 'none') {
      state.recurrenceType = 'weekly'
      mergeWeekdayDays(state, WORKDAY_VALUES)
    }
  })
  takeFirst(RECURRENCE_WEEKENDS, () => {
    if (state.recurrenceType === 'none') {
      state.recurrenceType = 'weekly'
      mergeWeekdayDays(state, WEEKEND_VALUES)
    }
  })
  takeFirst(RECURRENCE_DAILY, () => {
    if (state.recurrenceType === 'none') state.recurrenceType = 'daily'
  })
  takeFirst(RECURRENCE_WEEKLY, (match) => {
    const days = [...match[1]]
      .map((char) => WEEKDAY_VALUES[char])
      .filter((value) => value !== undefined)
    if (state.recurrenceType === 'none') {
      state.recurrenceType = 'weekly'
      if (days.length > 0) mergeWeekdayDays(state, days)
    }
  })
  takeFirst(RECURRENCE_WEEKLY_BARE, () => {
    if (state.recurrenceType === 'none') state.recurrenceType = 'weekly'
  })
  // 每月15号 anchors startsOn to the next occurrence of that day …
  takeFirst(RECURRENCE_MONTHLY, (match) => {
    if (state.recurrenceType === 'none') {
      state.recurrenceType = 'monthly'
      applyMonthDayDate(state, Number(match[1]))
    }
  })
  // … while bare 每月 anchors to the month day of startsOn.
  takeFirst(RECURRENCE_MONTHLY_BARE, () => {
    if (state.recurrenceType === 'none') state.recurrenceType = 'monthly'
  })

  return working
}

function applyDateTokens(state: MutableState, text: string): string {
  let working = text
  const removeFirst = (pattern: RegExp, apply: (match: RegExpExecArray) => void) => {
    pattern.lastIndex = 0
    const match = pattern.exec(working)
    if (!match) return
    working = working.slice(0, match.index) + working.slice(match.index + match[0].length)
    apply(match)
  }

  removeFirst(RELATIVE_DAY, (match) => applyRelativeDay(state, match[0]))
  removeFirst(NEXT_WEEK_DAY, (match) => applyNextWeekDate(state, WEEKDAY_VALUES[match[1]]))
  removeFirst(MONTH_DAY, (match) => {
    const month = Number(match[1])
    const day = Number(match[2])
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      state.ambiguous = true
      return
    }
    const today = startOfLocalDay(state.today)
    let candidate = new Date(today.getFullYear(), month - 1, day)
    if (formatDate(candidate) < formatDate(today)) {
      candidate = new Date(today.getFullYear() + 1, month - 1, day)
    }
    state.startsOn = formatDate(candidate)
    state.hasDate = true
  })
  removeFirst(PLAIN_WEEK_DAY, (match) => applyThisWeekDate(state, WEEKDAY_VALUES[match[1]]))

  return working
}

interface ClockResolution {
  startMinutes: number
  endMinutes?: number
}

function resolveClockHours(
  modifier: string | undefined,
  hour: number
): number | null {
  if (hour < 0 || hour > 23) return null
  if (modifier === '上午' || modifier === '早上' || modifier === '早晨') {
    return hour % 12
  }
  if (modifier === '中午') return hour % 12 === 0 ? 12 : hour
  if (modifier === '下午' || modifier === '晚上' || modifier === '傍晚') {
    return hour < 12 ? hour + 12 : hour
  }
  // Bare hour without a modifier follows the evening convention for 1-6.
  return hour >= 1 && hour <= 6 ? hour + 12 : hour
}

function applyClockTokens(state: MutableState, text: string): string {
  CLOCK.lastIndex = 0
  const match = CLOCK.exec(text)
  if (!match) return text

  const hour = parseClockNumber(match[2])
  if (hour === null) {
    state.ambiguous = true
    return text
  }
  const resolved = resolveClockHours(match[1], hour)
  if (resolved === null) {
    state.ambiguous = true
    return text
  }
  const half = match[0].includes('半')
  const explicitMinutes = parseClockMinutes(match[3])
  const startMinutes = resolved * 60 + (half ? 30 : (explicitMinutes ?? 0))
  state.startTime = minutesToTime(startMinutes)
  state.endTime = minutesToTime(startMinutes + 60)
  state.hasTime = true

  // Support an explicit range such as 下午3点到5点 / 下午3点到晚上9点.
  const tail = text.slice(match.index + match[0].length)
  const rangeMatch = /^\s*[到至~—-]\s*(上午|早上|早晨|中午|下午|晚上|傍晚)?\s*([0-9]{1,2}|[一二三四五六七八九十两]+)点(?:半|([0-9]{1,2})分)?/.exec(tail)
  if (rangeMatch) {
    const endHour = parseClockNumber(rangeMatch[2])
    const resolvedEndHour = endHour === null ? null : resolveClockHours(rangeMatch[1], endHour)
    if (resolvedEndHour !== null) {
      const endMinutesValue = parseClockMinutes(rangeMatch[3])
      const end = resolvedEndHour * 60 + (rangeMatch[0].includes('半') ? 30 : (endMinutesValue ?? 0))
      if (end > startMinutes) {
        state.endTime = minutesToTime(end)
        return text.slice(0, match.index) + text.slice(match.index + match[0].length + rangeMatch[0].length)
      }
    }
  }

  return text.slice(0, match.index) + text.slice(match.index + match[0].length)
}

function removeTagSpans(text: string, spans: Array<[number, number]>): string {
  if (spans.length === 0) return text
  let result = ''
  let cursor = 0
  for (const [start, end] of spans) {
    result += text.slice(cursor, start)
    cursor = end
  }
  return result + text.slice(cursor)
}

function matchProjectForTag(
  tag: string,
  projects: Array<{ id: string; name: string }>
): string | null {
  const normalizedTag = tag.toLowerCase()
  // An empty project name would substring-match every tag; skip those.
  const usable = projects.filter((project) => project.name.trim() !== '')
  const exact = usable.find((project) => project.name.toLowerCase() === normalizedTag)
  if (exact) return exact.id
  const contains = usable.find(
    (project) =>
      project.name.toLowerCase().includes(normalizedTag) ||
      normalizedTag.includes(project.name.toLowerCase())
  )
  return contains ? contains.id : null
}

function cleanTitle(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/^[\s，,、。.!！?？~—-]+|[\s，,、。.!！?？~—-]+$/g, '')
    .trim()
}

export function parseQuickCaptureText(
  text: string,
  options: QuickCaptureParseOptions = {}
): QuickCaptureParseResult {
  const projects = options.projects ?? []
  const today = startOfLocalDay(options.today ?? new Date())
  const state: MutableState = {
    today,
    recurrenceType: 'none',
    weeklyDays: [],
    interval: 1,
    hasDate: false,
    hasTime: false,
    hasRecurrence: false,
    ambiguous: false,
  }

  let priority: number | null = null
  let working = text

  const leading = LEADING_PRIORITY.exec(working)
  if (leading) {
    priority = Math.min(leading[0].trim().length, 3)
    working = working.slice(leading[0].length)
  }
  const trailing = TRAILING_PRIORITY.exec(working)
  if (trailing) {
    const trailingPriority = Math.min(trailing[0].trim().length, 3)
    if (priority === null || trailingPriority > priority) priority = trailingPriority
    working = working.slice(0, working.length - trailing[0].length)
  }

  // #tags: only tags that resolve to a project are removed from the title.
  const tagSpans: Array<[number, number]> = []
  let projectID: string | null = null
  TAG.lastIndex = 0
  let tagMatch = TAG.exec(working)
  while (tagMatch) {
    const tag = tagMatch[0].slice(1)
    const matchedProject = matchProjectForTag(tag, projects)
    if (matchedProject && projectID === null) {
      projectID = matchedProject
      tagSpans.push([tagMatch.index, tagMatch.index + tagMatch[0].length])
    }
    tagMatch = TAG.exec(working)
  }
  working = removeTagSpans(working, tagSpans)

  working = applyRecurrenceTokens(state, working)
  working = applyDateTokens(state, working)
  working = applyClockTokens(state, working)

  // Ambiguous expressions stay in the title untouched so the user can fix them.
  if (/下(?:个)?(?:周|星期)(?![一二三四五六日天])/.test(working)) state.ambiguous = true
  if (!working.includes('每') && /工作日/.test(working)) state.ambiguous = true
  if (!working.includes('每') && /周末/.test(working)) state.ambiguous = true

  const cleaned = cleanTitle(working)
  const title = cleaned === '' ? text.trim() : cleaned

  const hasScheduleSignal = state.hasDate || state.hasTime || state.hasRecurrence
  const schedule: QuickCaptureSchedulePatch | null = hasScheduleSignal
    ? {
        recurrenceType: state.recurrenceType,
        ...(state.weeklyDays.length > 0 ? { weeklyDays: state.weeklyDays } : {}),
        ...(state.interval > 1 ? { interval: state.interval } : {}),
        ...(state.hasTime ? { timingType: 'time_block' as TimingType } : {}),
        ...(!state.hasTime && state.hasDate ? { timingType: 'date' as TimingType } : {}),
        ...(!state.hasTime && !state.hasDate && state.hasRecurrence ? { timingType: 'date' as TimingType } : {}),
        ...(state.startsOn !== undefined ? { startsOn: state.startsOn } : {}),
        ...(state.startTime !== undefined ? { startTime: state.startTime } : {}),
        ...(state.endTime !== undefined ? { endTime: state.endTime } : {}),
      }
    : null

  return { title, projectID, priority, schedule, ambiguous: state.ambiguous }
}