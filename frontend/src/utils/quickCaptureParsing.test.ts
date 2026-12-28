import { describe, expect, it } from 'vitest'
import { parseQuickCaptureText } from './quickCaptureParsing'

// 2026-12-28 is a Monday; every fixture anchors to it for determinism.
// Week layout used below:
//   Mon 2026-12-28 … Fri 2027-01-01, Sat 2027-01-02, Sun 2027-01-03
//   Next week: Mon 2027-01-04 … Fri 2027-01-08, Sat 2027-01-09, Sun 2027-01-10
const TODAY = new Date(2026, 11, 28)

const PROJECTS = [
  { id: 'proj-work', name: '工作' },
  { id: 'proj-home', name: '家庭' },
  { id: 'proj-reading', name: '读书计划' },
]

const OPTIONS = { today: TODAY, projects: PROJECTS }

describe('parseQuickCaptureText: relative days', () => {
  it('resolves 今天/明天/后天/大后天 against the reference date', () => {
    expect(parseQuickCaptureText('今天写周报', OPTIONS).schedule?.startsOn).toBe('2026-12-28')
    expect(parseQuickCaptureText('明天写周报', OPTIONS).schedule?.startsOn).toBe('2026-12-29')
    expect(parseQuickCaptureText('后天写周报', OPTIONS).schedule?.startsOn).toBe('2026-12-30')
    expect(parseQuickCaptureText('大后天写周报', OPTIONS).schedule?.startsOn).toBe('2026-12-31')
  })

  it('keeps the original text as the title when tokens consume everything', () => {
    const result = parseQuickCaptureText('明天', OPTIONS)
    expect(result.title).toBe('明天')
    expect(result.schedule).toEqual({
      recurrenceType: 'none',
      timingType: 'date',
      startsOn: '2026-12-29',
    })
  })
})

describe('parseQuickCaptureText: weekday expressions', () => {
  it('resolves 下周X to next week', () => {
    expect(parseQuickCaptureText('下周一例会', OPTIONS).schedule?.startsOn).toBe('2027-01-04')
    expect(parseQuickCaptureText('下周五例会', OPTIONS).schedule?.startsOn).toBe('2027-01-08')
    expect(parseQuickCaptureText('下周六跑步', OPTIONS).schedule?.startsOn).toBe('2027-01-09')
    expect(parseQuickCaptureText('下周日休息', OPTIONS).schedule?.startsOn).toBe('2027-01-10')
  })

  it('resolves bare 周X to this week (today or the upcoming weekday)', () => {
    expect(parseQuickCaptureText('周一例会', OPTIONS).schedule?.startsOn).toBe('2026-12-28')
    expect(parseQuickCaptureText('周五例会', OPTIONS).schedule?.startsOn).toBe('2027-01-01')
    expect(parseQuickCaptureText('周日休息', OPTIONS).schedule?.startsOn).toBe('2027-01-03')
  })

  it('treats a bare 下周 without a weekday as ambiguous and keeps it in the title', () => {
    const result = parseQuickCaptureText('下周提醒我交报告', OPTIONS)
    expect(result.ambiguous).toBe(true)
    expect(result.title).toBe('下周提醒我交报告')
    expect(result.schedule).toBeNull()
  })
})

describe('parseQuickCaptureText: month-day expressions', () => {
  it('resolves X月X日 to the next occurrence', () => {
    // 2026-03-05 is in the past relative to the reference date → rolls to next year.
    expect(parseQuickCaptureText('3月5日体检', OPTIONS).schedule?.startsOn).toBe('2027-03-05')
    // 2026-12-30 is still upcoming → stays in this year.
    expect(parseQuickCaptureText('12月30号提交', OPTIONS).schedule?.startsOn).toBe('2026-12-30')
    expect(parseQuickCaptureText('1月5日提交', OPTIONS).schedule?.startsOn).toBe('2027-01-05')
  })

  it('flags an invalid month as ambiguous', () => {
    const result = parseQuickCaptureText('13月5日提交', OPTIONS)
    expect(result.ambiguous).toBe(true)
  })
})

describe('parseQuickCaptureText: clock times', () => {
  it('resolves modifier-prefixed clocks', () => {
    expect(parseQuickCaptureText('下午3点开会', OPTIONS).schedule).toEqual({
      recurrenceType: 'none',
      timingType: 'time_block',
      startTime: '15:00',
      endTime: '16:00',
    })
    expect(parseQuickCaptureText('上午9点例会', OPTIONS).schedule?.startTime).toBe('09:00')
    expect(parseQuickCaptureText('晚上8点半复盘', OPTIONS).schedule?.startTime).toBe('20:30')
    expect(parseQuickCaptureText('晚上8点半复盘', OPTIONS).schedule?.endTime).toBe('21:30')
    expect(parseQuickCaptureText('中午12点吃饭', OPTIONS).schedule?.startTime).toBe('12:00')
    expect(parseQuickCaptureText('下午2点15分提交', OPTIONS).schedule?.startTime).toBe('14:15')
  })

  it('applies the evening convention to bare hours 1-6', () => {
    expect(parseQuickCaptureText('3点提醒我', OPTIONS).schedule?.startTime).toBe('15:00')
    expect(parseQuickCaptureText('7点提醒我', OPTIONS).schedule?.startTime).toBe('07:00')
  })

  it('supports explicit ranges', () => {
    const result = parseQuickCaptureText('下午3点到5点开会', OPTIONS)
    expect(result.schedule?.startTime).toBe('15:00')
    expect(result.schedule?.endTime).toBe('17:00')
    expect(result.title).toBe('开会')

    const withModifier = parseQuickCaptureText('下午3点到晚上9点开会', OPTIONS)
    expect(withModifier.schedule?.endTime).toBe('21:00')
  })

  it('flags an out-of-range hour as ambiguous and keeps the text', () => {
    const result = parseQuickCaptureText('25点提醒', OPTIONS)
    expect(result.ambiguous).toBe(true)
    expect(result.schedule).toBeNull()
    expect(result.title).toBe('25点提醒')
  })
})

describe('parseQuickCaptureText: recurrence', () => {
  it('parses daily recurrence', () => {
    const result = parseQuickCaptureText('每天9点跑步', OPTIONS)
    expect(result.schedule).toEqual({
      recurrenceType: 'daily',
      timingType: 'time_block',
      startTime: '09:00',
      endTime: '10:00',
    })
    expect(result.title).toBe('跑步')
  })

  it('parses weekly recurrence with explicit weekdays', () => {
    expect(parseQuickCaptureText('每周一例会', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      weeklyDays: [1],
      timingType: 'date',
    })
    expect(parseQuickCaptureText('每周一三五开会', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      weeklyDays: [1, 3, 5],
      timingType: 'date',
    })
    expect(parseQuickCaptureText('每周日休息', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      weeklyDays: [0],
      timingType: 'date',
    })
  })

  it('parses workday and weekend recurrence', () => {
    expect(parseQuickCaptureText('每个工作日9点站会', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      weeklyDays: [1, 2, 3, 4, 5],
      timingType: 'time_block',
      startTime: '09:00',
      endTime: '10:00',
    })
    expect(parseQuickCaptureText('每周末大扫除', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      weeklyDays: [0, 6],
      timingType: 'date',
    })
  })

  it('parses biweekly recurrence', () => {
    expect(parseQuickCaptureText('每两周复盘', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      interval: 2,
      timingType: 'date',
    })
    expect(parseQuickCaptureText('隔周复盘', OPTIONS).schedule?.interval).toBe(2)
    expect(parseQuickCaptureText('每周复盘', OPTIONS).schedule).toEqual({
      recurrenceType: 'weekly',
      timingType: 'date',
    })
  })

  it('parses monthly recurrence', () => {
    // 15号 of the current month is already past on 2026-12-28 → rolls to next month.
    expect(parseQuickCaptureText('每月15号还书', OPTIONS).schedule).toEqual({
      recurrenceType: 'monthly',
      timingType: 'date',
      startsOn: '2027-01-15',
    })
    expect(parseQuickCaptureText('每月复盘', OPTIONS).schedule).toEqual({
      recurrenceType: 'monthly',
      timingType: 'date',
    })
  })

  it('keeps bare 工作日/周末 without 每 in the title and flags ambiguity', () => {
    const workday = parseQuickCaptureText('工作日练习', OPTIONS)
    expect(workday.ambiguous).toBe(true)
    expect(workday.title).toBe('工作日练习')
    expect(workday.schedule).toBeNull()

    const weekend = parseQuickCaptureText('周末安排', OPTIONS)
    expect(weekend.ambiguous).toBe(true)
    expect(weekend.title).toBe('周末安排')
  })
})

describe('parseQuickCaptureText: project tags', () => {
  it('matches tags to projects exactly and by substring', () => {
    expect(parseQuickCaptureText('#工作 买牛奶', OPTIONS).projectID).toBe('proj-work')
    expect(parseQuickCaptureText('#工作项目 买牛奶', OPTIONS).projectID).toBe('proj-work')
    expect(parseQuickCaptureText('#家庭日安排', OPTIONS).projectID).toBe('proj-home')
  })

  it('removes only matched tags from the title', () => {
    expect(parseQuickCaptureText('#工作 买牛奶', OPTIONS).title).toBe('买牛奶')
    const unmatched = parseQuickCaptureText('#unknown 买牛奶', OPTIONS)
    expect(unmatched.projectID).toBeNull()
    expect(unmatched.title).toBe('#unknown 买牛奶')
  })
})

describe('parseQuickCaptureText: priority markers', () => {
  it('reads leading and trailing ! markers', () => {
    expect(parseQuickCaptureText('!!买牛奶', OPTIONS).priority).toBe(2)
    expect(parseQuickCaptureText('买牛奶！！！', OPTIONS).priority).toBe(3)
    expect(parseQuickCaptureText('！开会', OPTIONS).priority).toBe(1)
    expect(parseQuickCaptureText('开会!', OPTIONS).priority).toBe(1)
    expect(parseQuickCaptureText('买牛奶', OPTIONS).priority).toBeNull()
  })

  it('takes the stronger marker when both ends carry one', () => {
    const result = parseQuickCaptureText('!!!开会!!', OPTIONS)
    expect(result.priority).toBe(3)
    expect(result.title).toBe('开会')
  })
})

describe('parseQuickCaptureText: passthrough and combinations', () => {
  it('passes plain text through untouched', () => {
    const result = parseQuickCaptureText('买牛奶', OPTIONS)
    expect(result).toEqual({
      title: '买牛奶',
      projectID: null,
      priority: null,
      schedule: null,
      ambiguous: false,
    })
  })

  it('handles a combined capture end to end', () => {
    const result = parseQuickCaptureText('明天下午3点 #工作 提交周报!!', OPTIONS)
    expect(result.title).toBe('提交周报')
    expect(result.projectID).toBe('proj-work')
    expect(result.priority).toBe(2)
    expect(result.schedule).toEqual({
      recurrenceType: 'none',
      timingType: 'time_block',
      startsOn: '2026-12-29',
      startTime: '15:00',
      endTime: '16:00',
    })
    expect(result.ambiguous).toBe(false)
  })

  it('never produces an empty title', () => {
    expect(parseQuickCaptureText('每天', OPTIONS).title).toBe('每天')
    expect(parseQuickCaptureText('', OPTIONS).title).toBe('')
  })
})