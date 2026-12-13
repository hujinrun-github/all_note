import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TaskDomainAPIError, type CalendarEntryV2 } from '../api/taskDomain'
import {
  useCalendarEntries,
  useCompleteOccurrenceMutation,
  useCreateTaskMutation,
  useOccurrences,
  useProjects,
  useReopenOccurrenceMutation,
  useRescheduleOccurrenceMutation,
  useRescheduleThisAndFollowingMutation,
} from '../hooks/useTaskDomain'
import CalendarV2 from './CalendarV2'

vi.mock('../hooks/useTaskDomain', () => ({
  useCalendarEntries: vi.fn(),
  useCompleteOccurrenceMutation: vi.fn(),
  useCreateTaskMutation: vi.fn(),
  useOccurrences: vi.fn(),
  useProjects: vi.fn(),
  useReopenOccurrenceMutation: vi.fn(),
  useRescheduleOccurrenceMutation: vi.fn(),
  useRescheduleThisAndFollowingMutation: vi.fn(),
}))

const entries: CalendarEntryV2[] = [
  {
    project_id: 'project-1',
    project_revision: 2,
    task_id: 'task-all-day',
    task_revision: 7,
    schedule_revision: 5,
    task_title: '发布准备',
    occurrence_id: 'occurrence-all-day',
    occurrence_key: 'once',
    occurrence_revision: 11,
    generated_schedule_revision: 3,
    execution_status: 'open',
    timing_type: 'date',
    timezone: 'Asia/Shanghai',
    recurring: false,
    planned_date: '2026-07-22',
    all_day_end_date: '2026-07-25',
  },
  {
    project_id: 'project-1',
    project_revision: 2,
    task_id: 'task-time',
    task_revision: 8,
    schedule_revision: 6,
    task_title: '设计评审',
    occurrence_id: 'occurrence-time',
    occurrence_key: '2026-07-23',
    occurrence_revision: 12,
    generated_schedule_revision: 6,
    execution_status: 'active',
    timing_type: 'time_block',
    timezone: 'Asia/Shanghai',
    recurring: true,
    planned_date: '2026-07-23',
    planned_start_at: '2026-07-23T01:30:00Z',
    planned_end_at: '2026-07-23T02:30:00Z',
  },
  {
    project_id: 'project-1',
    project_revision: 2,
    task_id: 'task-all-day-same-day',
    task_revision: 9,
    schedule_revision: 7,
    task_title: '补充材料整理',
    occurrence_id: 'occurrence-all-day-same-day',
    occurrence_key: 'once',
    occurrence_revision: 13,
    generated_schedule_revision: 7,
    execution_status: 'open',
    timing_type: 'date',
    timezone: 'Asia/Shanghai',
    recurring: false,
    planned_date: '2026-07-23',
    all_day_end_date: '2026-07-24',
  },
  {
    project_id: 'project-1',
    project_revision: 2,
    task_id: 'task-done',
    task_revision: 4,
    schedule_revision: 2,
    task_title: '已完成回顾',
    occurrence_id: 'occurrence-done',
    occurrence_key: 'once',
    occurrence_revision: 9,
    generated_schedule_revision: 2,
    execution_status: 'done',
    timing_type: 'date',
    timezone: 'Asia/Shanghai',
    recurring: false,
    planned_date: '2026-07-24',
    all_day_end_date: '2026-07-25',
  },
  {
    project_id: 'project-1',
    project_revision: 2,
    task_id: 'task-unscheduled',
    task_revision: 1,
    schedule_revision: 1,
    task_title: '不应出现在日历',
    occurrence_id: 'occurrence-unscheduled',
    occurrence_key: 'once',
    occurrence_revision: 1,
    generated_schedule_revision: 1,
    execution_status: 'open',
    timing_type: 'unscheduled',
    timezone: 'Asia/Shanghai',
    recurring: false,
  },
]

const onlyThisMock = vi.fn()
const followingMock = vi.fn()
const reopenMock = vi.fn()
const completeMock = vi.fn()
const createTaskMock = vi.fn()

function mutationResult(mutateAsync: ReturnType<typeof vi.fn>) {
  return {
    mutateAsync,
    isPending: false,
    error: null,
    reset: vi.fn(),
  } as never
}

function renderCalendar() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <CalendarV2 initialDate="2026-07-23" initialTimezone="Asia/Shanghai" />
    </QueryClientProvider>
  )
}

describe('CalendarV2', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    onlyThisMock.mockResolvedValue({
      task_revision: 7,
      schedule_revision: 5,
      occurrence_revision: 12,
    })
    followingMock.mockResolvedValue({
      task_revision: 8,
      schedule_revision: 6,
      schedule_version: 4,
    })
    reopenMock.mockResolvedValue({
      task_revision: 4,
      schedule_revision: 2,
      occurrence_revisions: { 'occurrence-done': 10 },
    })
    completeMock.mockResolvedValue({
      task_revision: 7,
      schedule_revision: 5,
      occurrence_revisions: { 'occurrence-all-day': 12 },
    })
    createTaskMock.mockResolvedValue({})
    vi.mocked(useOccurrences).mockReturnValue({
      data: [],
    } as unknown as ReturnType<typeof useOccurrences>)
    vi.mocked(useProjects).mockReturnValue({
      data: [
        {
          id: 'project-1',
          name: '日语日常学习',
          kind: 'learning',
          horizon: 'long',
          status: 'active',
          revision: 1,
        },
      ],
      isLoading: false,
      isError: false,
    } as ReturnType<typeof useProjects>)
    vi.mocked(useCreateTaskMutation).mockReturnValue(
      mutationResult(createTaskMock) as ReturnType<typeof useCreateTaskMutation>
    )
    vi.mocked(useCalendarEntries).mockReturnValue({
      data: entries,
      isLoading: false,
      isFetching: false,
      isError: false,
    } as ReturnType<typeof useCalendarEntries>)
    vi.mocked(useRescheduleOccurrenceMutation).mockReturnValue(
      mutationResult(onlyThisMock)
    )
    vi.mocked(useRescheduleThisAndFollowingMutation).mockReturnValue(
      mutationResult(followingMock)
    )
    vi.mocked(useReopenOccurrenceMutation).mockReturnValue(
      mutationResult(reopenMock)
    )
    vi.mocked(useCompleteOccurrenceMutation).mockReturnValue(
      mutationResult(completeMock)
    )
  })

  afterEach(() => vi.useRealTimers())

  it('browses the mini calendar independently and jumps to the selected week', async () => {
    renderCalendar()
    const user = userEvent.setup()
    const mini = screen.getByRole('region', { name: '迷你月历' })
    await user.click(
      within(mini).getByRole('button', { name: '迷你月历下个月' })
    )
    expect(
      screen.getByRole('button', { name: /编辑日程：设计评审/ })
    ).toBeVisible()
    await user.click(
      within(mini).getByRole('button', { name: '定位到2026-08-06' })
    )
    expect(useCalendarEntries).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: '2026-08-03', to: '2026-08-10' })
    )
    expect(
      screen.getByRole('button', { name: '定位到2026-08-06' })
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('uses the display timezone for a timed agenda entry without a planned date', async () => {
    vi.mocked(useCalendarEntries).mockReturnValue({
      data: [
        {
          ...entries[1],
          planned_date: undefined,
          planned_start_at: '2026-07-22T17:30:00Z',
        },
      ],
      isLoading: false,
      isFetching: false,
      isError: false,
    } as ReturnType<typeof useCalendarEntries>)
    renderCalendar()
    await userEvent.setup().click(screen.getByRole('button', { name: '清单' }))
    expect(
      screen.getByRole('button', { name: '编辑日程：设计评审' })
    ).toHaveTextContent('01:30')
  })

  it('renders date occurrences in the all-day lane, time blocks in the grid, and hides unscheduled work', () => {
    renderCalendar()

    const allDayLane = screen.getByRole('region', { name: '全天安排' })
    const timeGrid = screen.getByRole('region', { name: '时间安排' })
    const allDayEntry = within(allDayLane).getByRole('button', {
      name: /编辑日程：发布准备/,
    })

    expect(allDayEntry).toHaveTextContent('发布准备')
    expect(allDayEntry).toHaveTextContent('7月22日–7月24日')
    expect(allDayEntry).toHaveAttribute('data-exclusive-end', '2026-07-25')
    expect(allDayEntry).toHaveAttribute('data-calendar-row', '1')
    expect(
      within(allDayLane).getByRole('button', {
        name: /编辑日程：补充材料整理/,
      })
    ).toHaveAttribute('data-calendar-row', '2')
    expect(
      within(timeGrid).getByRole('button', { name: /编辑日程：设计评审/ })
    ).toHaveTextContent('09:30–10:30')
    expect(screen.queryByText('不应出现在日历')).not.toBeInTheDocument()
  })

  it('completes a calendar occurrence from its checkbox without opening the editor', async () => {
    const user = userEvent.setup()
    renderCalendar()

    await user.click(screen.getByRole('button', { name: '完成发布准备' }))

    expect(completeMock).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-all-day',
      occurrenceID: 'occurrence-all-day',
      expectedRevisions: {
        expected_task_revision: 7,
        expected_schedule_revision: 5,
        expected_occurrence_revisions: { 'occurrence-all-day': 11 },
      },
    })
    expect(
      screen.queryByRole('button', { name: '保存日程' })
    ).not.toBeInTheDocument()
  })

  it('creates an editable schedule from the selected week-grid time', async () => {
    const user = userEvent.setup()
    renderCalendar()

    await user.click(
      screen.getByRole('button', { name: '新增日程：7月23日 14:30' })
    )

    const dialog = screen.getByRole('dialog', { name: '新增日程' })
    expect(within(dialog).getByLabelText('日程日期')).toHaveValue('2026-07-23')
    expect(within(dialog).getByLabelText('开始时间')).toHaveValue('14:30')
    expect(within(dialog).getByLabelText('结束时间')).toHaveValue('15:00')

    await user.type(within(dialog).getByLabelText('日程标题'), '客户方案沟通')
    fireEvent.change(within(dialog).getByLabelText('开始时间'), {
      target: { value: '15:15' },
    })
    fireEvent.change(within(dialog).getByLabelText('结束时间'), {
      target: { value: '16:00' },
    })
    await user.click(within(dialog).getByRole('button', { name: '创建日程' }))

    expect(createTaskMock).toHaveBeenCalledWith({
      project_id: 'project-1',
      title: '客户方案沟通',
      description: undefined,
      priority: 0,
      schedule: {
        recurrence_type: 'none',
        timing_type: 'time_block',
        timezone: 'Asia/Shanghai',
        starts_on: '2026-07-23',
        local_start_time: '15:15',
        duration_minutes: 45,
      },
    })
  })

  it('reschedules only the selected occurrence by default with independent revisions', async () => {
    const user = userEvent.setup()
    renderCalendar()

    await user.click(screen.getByRole('button', { name: /编辑日程：发布准备/ }))
    expect(screen.getByRole('radio', { name: '仅本次' })).toBeChecked()
    fireEvent.change(screen.getByLabelText('计划日期'), {
      target: { value: '2026-07-24' },
    })
    await user.click(screen.getByRole('button', { name: '保存日程' }))

    expect(onlyThisMock).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-all-day',
      occurrenceID: 'occurrence-all-day',
      input: {
        expected_task_revision: 7,
        expected_schedule_revision: 5,
        expected_occurrence_revision: 11,
        timing: {
          timing_type: 'date',
          timezone: 'Asia/Shanghai',
          planned_date: '2026-07-24',
          all_day_end_date: '2026-07-25',
        },
      },
    })
  })

  it('closes the desktop schedule editor with Escape without saving', async () => {
    const user = userEvent.setup()
    renderCalendar()

    await user.click(screen.getByRole('button', { name: /编辑日程：发布准备/ }))
    expect(screen.getByRole('button', { name: '保存日程' })).toBeVisible()

    await user.keyboard('{Escape}')

    expect(
      screen.queryByRole('button', { name: '保存日程' })
    ).not.toBeInTheDocument()
    expect(onlyThisMock).not.toHaveBeenCalled()
  })

  it('updates only the timing of this and following occurrences', async () => {
    const user = userEvent.setup()
    renderCalendar()

    await user.click(screen.getByRole('button', { name: /编辑日程：设计评审/ }))
    await user.click(screen.getByRole('radio', { name: '本次及以后' }))
    expect(screen.getByText(/保留原重复规则/)).toBeVisible()
    fireEvent.change(screen.getByLabelText('开始时间'), {
      target: { value: '10:00' },
    })
    await user.click(screen.getByRole('button', { name: '保存日程' }))

    expect(onlyThisMock).not.toHaveBeenCalled()
    expect(followingMock).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-time',
      input: {
        expected_task_revision: 8,
        expected_schedule_revision: 6,
        effective_from: '2026-07-23',
        timing: {
          timing_type: 'time_block',
          local_start_time: '10:00',
          duration_minutes: 60,
        },
      },
    })
  })

  it('shows pre-work and cross-midnight blocks on their dates in the display timezone', async () => {
    const user = userEvent.setup()
    vi.mocked(useCalendarEntries).mockReturnValue({
      data: [
        {
          ...entries.find((entry) => entry.task_id === 'task-time')!,
          timezone: 'Asia/Shanghai',
          planned_date: '2026-07-23',
          planned_start_at: '2026-07-22T23:30:00+08:00',
          planned_end_at: '2026-07-23T00:15:00+08:00',
        },
      ],
      isFetching: false,
    } as ReturnType<typeof useCalendarEntries>)
    renderCalendar()

    expect(
      screen.getByRole('button', { name: /编辑日程：.*7月22日 23:30$/ })
    ).toHaveTextContent('23:30–24:00')
    expect(
      screen.getByRole('button', { name: /编辑日程：.*7月23日 00:00$/ })
    ).toHaveTextContent('00:00–00:15')
    await user.selectOptions(screen.getByLabelText('显示时区'), 'UTC')
    expect(
      screen.getByRole('button', { name: /编辑日程：.*7月22日 15:30$/ })
    ).toHaveTextContent('15:30–16:15')
    expect(screen.getByRole('button', { name: /凌晨/ })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  it('prevents moving done occurrences and offers the explicit reopen command', async () => {
    const user = userEvent.setup()
    renderCalendar()

    const doneEntry = screen.getByRole('button', {
      name: /编辑日程：已完成回顾/,
    })
    expect(doneEntry).toHaveAttribute('draggable', 'false')
    await user.click(doneEntry)

    expect(screen.getByRole('alert')).toHaveTextContent(
      '已完成的任务不能移动，请先重新打开'
    )
    expect(screen.getByRole('button', { name: '保存日程' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '重新打开任务' }))

    expect(reopenMock).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-done',
      occurrenceID: 'occurrence-done',
      expectedRevisions: {
        expected_task_revision: 4,
        expected_schedule_revision: 2,
        expected_occurrence_revisions: { 'occurrence-done': 9 },
      },
    })
  })

  it('asks for a concrete UTC offset when the selected local time is ambiguous', async () => {
    const user = userEvent.setup()
    onlyThisMock
      .mockRejectedValueOnce(
        new TaskDomainAPIError(
          400,
          'ambiguous_local_time',
          '请选择这个本地时间对应的时区偏移',
          false,
          {
            offset_candidates: [
              { offset_seconds: -14400, utc: '2026-11-01T05:30:00Z' },
              { offset_seconds: -18000, utc: '2026-11-01T06:30:00Z' },
            ],
          }
        )
      )
      .mockResolvedValueOnce({
        task_revision: 8,
        schedule_revision: 6,
        occurrence_revision: 13,
      })
    renderCalendar()

    await user.selectOptions(
      screen.getByLabelText('显示时区'),
      'America/New_York'
    )
    await user.click(screen.getByRole('button', { name: /编辑日程：设计评审/ }))
    fireEvent.change(screen.getByLabelText('计划日期'), {
      target: { value: '2026-11-01' },
    })
    await user.click(screen.getByRole('button', { name: '保存日程' }))

    const offsetChoice = await screen.findByRole('radio', {
      name: /UTC-05:00/,
    })
    await user.click(offsetChoice)
    await user.click(screen.getByRole('button', { name: '保存日程' }))

    expect(onlyThisMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          selected_offsets: { '2026-11-01': -18000 },
        }),
      })
    )
  })

  it('queries the visible week with an exclusive end and the selected timezone', () => {
    renderCalendar()

    expect(useCalendarEntries).toHaveBeenCalledWith({
      from: '2026-07-20',
      to: '2026-07-27',
      timezone: 'Asia/Shanghai',
    })
  })

  it('switches between real week, month, and year ranges from the display control', async () => {
    const user = userEvent.setup()
    renderCalendar()

    const viewControl = screen.getByRole('group', { name: '日历视图' })
    expect(
      within(viewControl).getByRole('button', { name: '周' })
    ).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(viewControl).getByRole('button', { name: '月' }))

    expect(screen.getByRole('grid', { name: '2026年7月日历' })).toBeVisible()
    expect(useCalendarEntries).toHaveBeenLastCalledWith({
      from: '2026-06-29',
      to: '2026-08-03',
      timezone: 'Asia/Shanghai',
    })

    await user.click(screen.getByRole('button', { name: '下一月' }))

    expect(screen.getByText('2026年8月')).toBeVisible()
    expect(useCalendarEntries).toHaveBeenLastCalledWith({
      from: '2026-07-27',
      to: '2026-09-07',
      timezone: 'Asia/Shanghai',
    })

    await user.click(within(viewControl).getByRole('button', { name: '年' }))

    expect(screen.getByRole('region', { name: '2026年总览' })).toBeVisible()
    expect(useCalendarEntries).toHaveBeenLastCalledWith({
      from: '2026-01-01',
      to: '2027-01-01',
      timezone: 'Asia/Shanghai',
    })
  })

  it('drills down from the year overview into a month and then a week', async () => {
    const user = userEvent.setup()
    renderCalendar()

    await user.click(screen.getByRole('button', { name: '年' }))
    await user.click(screen.getByRole('button', { name: '查看2026年10月' }))

    expect(screen.getByRole('grid', { name: '2026年10月日历' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: '年' }))
    await user.click(
      screen.getByRole('button', { name: '2026年10月15日，0项安排' })
    )

    expect(screen.getByText('2026年10月12日–18日')).toBeVisible()
    expect(screen.getByRole('region', { name: '时间安排' })).toBeVisible()
  })
})
