import { expect, test, type Page } from '@playwright/test'

const title = '整理本周产品反馈，确认下一步改进计划'
const outsidePreviewTitle = '检查不在首页预览中的任务'
const projects = [
  {
    id: 'inbox',
    name: '收件箱',
    kind: 'standard',
    horizon: 'short',
    status: 'active',
    system_role: 'inbox',
    revision: 1,
  },
  {
    id: 'personal',
    name: '个人事务',
    kind: 'standard',
    horizon: 'long',
    status: 'active',
    system_role: 'personal',
    revision: 1,
  },
  {
    id: 'learning',
    name: '日语学习',
    kind: 'learning',
    horizon: 'long',
    status: 'active',
    revision: 1,
  },
]
const task = {
  id: 'task-1',
  project_id: 'personal',
  title,
  priority: 1,
  sort_order: 0,
  lifecycle_status: 'active',
  revision: 1,
  schedule_revision: 1,
}
const occurrence = {
  id: 'occurrence-1',
  task_id: task.id,
  project_id: 'personal',
  title,
  occurrence_key: 'once',
  execution_status: 'open',
  revision: 1,
  generated_schedule_revision: 1,
  task_revision: 1,
  schedule_revision: 1,
  planned_date: '2026-10-02',
  timing_type: 'date',
  timezone: 'Asia/Shanghai',
}
const note = {
  id: 'note-1',
  title: '产品反馈记录',
  body: '整理本周的用户反馈和行动项。',
  folder_id: '',
  tags: '["工作"]',
  projects: [],
  created_at: 1790906400,
  updated_at: 1790906400,
}

const aggregateMetadata = {
  workspace_id: 'workspace-web-regression',
  task_model_version: 2,
  runtime_epoch: 1,
  date: '2026-10-02',
  timezone: 'Asia/Shanghai',
  generated_at: '2026-10-02T02:00:00Z',
  read_consistency: 'planning_snapshot',
}

function workspaceSnapshot(completed = false) {
  const projectSummary = {
    completed_task_count: completed ? 3 : 2,
    total_actionable_task_count: 8,
    open_occurrence_count: completed ? 8 : 9,
    blocked_occurrence_count: 1,
    has_open_ended_recurrence: false,
    next_occurrence: completed
      ? null
      : { ...occurrence, project_name: '个人事务' },
    completion_percent: completed ? 38 : 25,
  }
  return {
    ...aggregateMetadata,
    facets: {
      today: completed ? 8 : 9,
      week: completed ? 11 : 12,
      month: completed ? 19 : 20,
      overdue: 2,
      unscheduled: 3,
      inbox: 0,
      completed_today: completed ? 2 : 1,
      completed_week: completed ? 5 : 4,
      completed_total: completed ? 8 : 7,
      draft: 2,
      recurring: 4,
    },
    // Counts deliberately exceed the bounded preview; the UI must trust facets.
    today: completed ? [] : [{ ...occurrence, project_name: '个人事务' }],
    projects: projects
      .filter((project) => project.system_role !== 'inbox')
      .map((project) => ({
        ...project,
        summary:
          project.id === 'personal'
            ? projectSummary
            : {
                ...projectSummary,
                completed_task_count: 1,
                total_actionable_task_count: 5,
                open_occurrence_count: 3,
                blocked_occurrence_count: 0,
                has_open_ended_recurrence: true,
                next_occurrence: null,
                completion_percent: null,
              },
      })),
    notes: {
      state: 'available',
      authority: 'platform_compatibility',
      as_of: aggregateMetadata.generated_at,
      items: [{ id: note.id, title: note.title, updated_at: note.updated_at }],
    },
    partial: false,
  }
}

const planningDate = '2026-09-30'
const meetingID = 'weekly-meeting'
const pendingTask = {
  ...occurrence,
  id: 'unplanned-task',
  task_id: 'unplanned-definition',
  title: '准备评审材料',
  planned_date: undefined,
  timing_type: 'unscheduled',
}
const weeklyMeeting = {
  ...occurrence,
  id: 'meeting-occurrence',
  task_id: meetingID,
  title: '每周例会',
  planned_date: planningDate,
  occurrence_key: planningDate,
  timing_type: 'time_block',
  recurring: true,
}

async function fixtureAPI(page: Page, calendarPlanning = false) {
  let plannedTask: Omit<typeof pendingTask, 'planned_date'> & {
    planned_date?: string
    planned_start_at?: string
    planned_end_at?: string
  } = pendingTask
  let meetingHour = 9
  await page.clock.setFixedTime(new Date('2026-10-02T10:00:00+08:00'))
  let completed = false
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const url = new URL(route.request().url())
      const path = url.pathname
      const data = (value: unknown) => route.fulfill({ json: { data: value } })
      const snapshot = workspaceSnapshot(completed)
      const currentOccurrence = completed
        ? { ...occurrence, execution_status: 'done', revision: 2 }
        : occurrence
      const currentTask = completed
        ? { ...task, lifecycle_status: 'completed', revision: 2 }
        : task
      if (path === '/api/task-domain/capabilities')
        return route.fulfill({ json: { model_version: 'v2', available: true } })
      if (path === '/api/auth/me')
        return data({
          user: {
            id: 'web-regression-user',
            display_name: '网页回归用户',
            email: 'web-regression@example.test',
            role: 'user',
            status: 'active',
          },
          workspace: {
            id: 'workspace-web-regression',
            name: '网页回归工作区',
          },
          must_change_password: false,
        })
      if (path === '/api/workspace/overview') return data(snapshot)
      if (path === '/api/task-workbench/facets') {
        const projectID = url.searchParams.get('project_id')
        const facets =
          projectID === 'personal'
            ? {
                ...snapshot.facets,
                today: completed ? 2 : 3,
                week: completed ? 3 : 4,
                month: completed ? 6 : 7,
                completed_total: completed ? 3 : 2,
              }
            : projectID === 'learning'
              ? Object.fromEntries(
                  Object.keys(snapshot.facets).map((key) => [key, 0])
                )
              : snapshot.facets
        return data({ ...aggregateMetadata, facets })
      }
      if (path === '/api/projects/personal/overview')
        return data({
          ...aggregateMetadata,
          project: snapshot.projects.find(
            (project) => project.id === 'personal'
          ),
        })
      if (path === '/api/projects/personal')
        return data({
          project: projects.find((project) => project.id === 'personal'),
        })
      if (path === '/api/projects')
        return data(
          url.searchParams.get('include') === 'summary'
            ? { ...aggregateMetadata, projects: snapshot.projects }
            : { projects }
        )
      if (path === '/api/tasks' && route.request().method() === 'POST')
        return data({ task, occurrences: [occurrence] })
      if (path === '/api/tasks')
        return data({
          tasks:
            url.searchParams.get('lifecycle_status') === 'draft'
              ? url.searchParams.get('project_id') === 'learning'
                ? []
                : [
                    {
                      ...task,
                      id: 'task-draft',
                      title: '起草下周计划',
                      lifecycle_status: 'draft',
                    },
                  ]
              : [currentTask],
        })
      if (path === '/api/tasks/task-1') return data({ task: currentTask })
      if (path === '/api/tasks/task-draft')
        return data({
          task: {
            ...task,
            id: 'task-draft',
            title: '起草下周计划',
            lifecycle_status: 'draft',
          },
        })
      if (path === '/api/tasks/task-outside-preview')
        return data({
          task: {
            ...task,
            id: 'task-outside-preview',
            title: outsidePreviewTitle,
          },
        })
      if (path === '/api/task-occurrences/occurrence-1/complete') {
        completed = true
        return data({
          task_revision: 2,
          occurrence_revisions: { [occurrence.id]: 2 },
        })
      }
      if (path === '/api/task-occurrences/occurrence-1')
        return data({ occurrence: currentOccurrence })
      if (path === '/api/task-occurrences/occurrence-outside-preview')
        return data({
          occurrence: {
            ...occurrence,
            id: 'occurrence-outside-preview',
            task_id: 'task-outside-preview',
            title: outsidePreviewTitle,
          },
        })
      if (
        calendarPlanning &&
        path === '/api/task-occurrences' &&
        url.searchParams.get('scope') === 'unscheduled'
      )
        return data({
          occurrences: plannedTask.planned_date ? [] : [plannedTask],
        })
      if (
        path === `/api/task-occurrences/${pendingTask.id}/schedule/only-this`
      ) {
        const { timing } = route.request().postDataJSON()
        plannedTask = {
          ...pendingTask,
          timing_type: timing.timing_type,
          planned_date: timing.planned_date,
          planned_start_at: `${timing.planned_date}T${timing.local_start_time}:00+08:00`,
          planned_end_at: `${timing.planned_date}T15:00:00+08:00`,
        }
        return data({
          task_revision: 1,
          schedule_revision: 1,
          occurrence_revision: 2,
        })
      }
      if (path === `/api/tasks/${meetingID}/schedule/this-and-following`) {
        const { timing } = route.request().postDataJSON()
        meetingHour = Number(timing.local_start_time.split(':')[0])
        return data({
          task_revision: 1,
          schedule_revision: 2,
          schedule_version: 2,
        })
      }
      if (path === '/api/task-occurrences') {
        const doneOnly =
          url.searchParams.get('execution_status') === 'done' ||
          url.searchParams.get('scope') === 'completed'
        return data({
          occurrences: doneOnly
            ? completed
              ? [currentOccurrence]
              : []
            : url.searchParams.get('scope') === 'overdue' ||
                ['inbox', 'learning'].includes(
                  url.searchParams.get('project_id') ?? ''
                )
              ? []
              : [
                  url.searchParams.get('scope') === 'unscheduled'
                    ? {
                        ...currentOccurrence,
                        planned_date: undefined,
                        timing_type: 'unscheduled',
                      }
                    : url.searchParams.get('recurring') === 'true'
                      ? {
                          ...currentOccurrence,
                          recurring: true,
                          recurrence_type: 'daily',
                        }
                      : currentOccurrence,
                ],
        })
      }
      if (path === '/api/calendar/entries')
        return data({
          entries: [
            {
              ...occurrence,
              project_revision: 1,
              task_title: title,
              occurrence_id: occurrence.id,
              occurrence_revision: 1,
              recurring: false,
              all_day_end_date: '2026-10-03',
            },
            ...(calendarPlanning ? [planningDate, '2026-10-07'] : [])
              .filter(
                (date) =>
                  date >= (url.searchParams.get('from') ?? '') &&
                  date < (url.searchParams.get('to') ?? '')
              )
              .map((date) => ({
                ...weeklyMeeting,
                project_revision: 1,
                task_title: weeklyMeeting.title,
                occurrence_id: `meeting-${date}`,
                occurrence_key: date,
                occurrence_revision: 1,
                planned_date: date,
                planned_start_at: `${date}T${String(meetingHour).padStart(2, '0')}:00:00+08:00`,
                planned_end_at: `${date}T${String(meetingHour + 1).padStart(2, '0')}:00:00+08:00`,
              })),
            ...(plannedTask.planned_date
              ? [
                  {
                    ...plannedTask,
                    project_revision: 1,
                    task_title: plannedTask.title,
                    occurrence_id: plannedTask.id,
                    occurrence_revision: 2,
                    recurring: false,
                  },
                ]
              : []),
          ],
        })
      if (path === '/api/notes')
        return route.fulfill({
          json: {
            data: {
              notes: [note],
            },
            pagination: { page: 1, page_size: 100, total: 1 },
          },
        })
      if (path === '/api/notes/note-1') return data({ note })
      if (path === '/api/notes/note-1/attachments')
        return data({ attachments: [] })
      if (path === '/api/notes/note-1/sync-binding')
        return data({ binding: null, candidates: [] })
      if (path === '/api/notes/note-1/content-import')
        return data({ import: null })
      if (path === '/api/sync/targets') return data({ targets: [] })
      if (path === '/api/search')
        return route.fulfill({
          json: {
            data: {
              items: [{ id: task.id, type: 'task', title, updated_at: 0 }],
            },
            pagination: { page: 1, page_size: 20, total: 1 },
          },
        })
      if (path === '/api/summary')
        return route.fulfill({
          json: {
            data: {
              groups: [
                {
                  date: '2026-10-02',
                  count: 1,
                  tasks: [
                    {
                      id: 'summary-task-1',
                      title: '完成网页回归检查',
                      done: 1,
                      project: { id: 'personal', name: '个人事务' },
                    },
                  ],
                },
              ],
              active_days: 1,
              project_count: 1,
            },
            pagination: { page: 1, page_size: 50, total: 1 },
          },
        })
      if (path === '/api/today')
        return data({
          todayTasks: [],
          overdueTasks: [],
          events: [],
          recentNotes: [],
        })
      return route.fulfill({
        status: 404,
        json: { error: { code: 'UNMOCKED', message: path } },
      })
    }
  )
}

async function expectNoPageOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('main')!
    return {
      document: document.documentElement.scrollWidth - innerWidth,
      main: main.scrollWidth - main.clientWidth,
    }
  })
  expect(overflow.document).toBeLessThanOrEqual(1)
  expect(overflow.main).toBeLessThanOrEqual(1)
}

test.beforeEach(async ({ page }, info) =>
  fixtureAPI(page, info.title.startsWith('changes the weekly meeting time'))
)

test('keeps project filters, calendar navigation and note reading usable across sections', async ({
  page,
  isMobile,
}) => {
  await page.goto('/tasks')
  const project = page.getByRole('combobox', { name: '按项目筛选' })
  if (isMobile) await project.selectOption('personal')
  else await page.getByRole('button', { name: '筛选项目 个人事务' }).click()
  await expect(project).toHaveValue('personal')
  await expect(page.getByRole('heading', { name: /10月2日/ })).toBeVisible()
  await expect(page.getByText(title, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(project).toHaveValue('')
  await expectNoPageOverflow(page)

  await page.goto('/calendar')
  const item = page.getByRole('button', { name: /编辑日程：整理本周产品反馈/ })
  await expect(item).toBeVisible()
  if (isMobile)
    await page
      .getByRole('combobox', { name: '日历项目筛选' })
      .selectOption('learning')
  else {
    await page.getByRole('button', { name: '定位到2026-10-01' }).click()
    await expect(
      page.getByRole('button', { name: '定位到2026-10-01' })
    ).toHaveAttribute('aria-pressed', 'true')
    await page
      .getByRole('group', { name: '日历项目筛选' })
      .getByRole('button', { name: '日语学习' })
      .click()
  }
  await expect(item).toHaveCount(0)
  await page.getByRole('button', { name: '新增日程', exact: true }).click()
  await expect(
    page.getByRole('combobox', { name: '日程归属项目' })
  ).toHaveValue('learning')
  await page.getByRole('button', { name: '关闭新增日程' }).click()
  await expectNoPageOverflow(page)

  await page.goto('/notes')
  if (isMobile) {
    await page.getByRole('button', { name: /筛选笔记/ }).click()
    await expect(page.getByLabel('笔记分类')).toBeVisible()
    await page.getByRole('button', { name: /收起筛选/ }).click()
    await page.getByRole('button', { name: /产品反馈记录.*整理本周/ }).click()
    await expect(page.getByRole('dialog', { name: /笔记预览/ })).toBeVisible()
  } else {
    await page.getByRole('button', { name: '专注阅读' }).click()
    await expect(page.getByLabel('搜索笔记', { exact: true })).toBeHidden()
    await expect(
      page.getByRole('heading', { name: '产品反馈记录' })
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByLabel('搜索笔记', { exact: true })).toBeVisible()
  }
  await expectNoPageOverflow(page)
})

test('task workbench trusts facets and loads only the active calendar-week content', async ({
  page,
}, info) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET') requests.push(new URL(request.url()))
  })
  await page.goto('/tasks')
  await expect(
    page.getByRole('tab', { name: '本周 12', exact: true })
  ).toHaveAttribute('aria-selected', 'true')
  await expect(
    page.getByRole('tab', { name: '本月 20', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('tab', { name: '今天 9', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('tab', { name: '已完成 7', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: '当前显示 1 项' })
  ).toBeVisible()

  const collections = requests.filter(
    (url) => url.pathname === '/api/task-occurrences'
  )
  expect(collections).toHaveLength(1)
  expect(Object.fromEntries(collections[0].searchParams)).toMatchObject({
    scope: 'upcoming',
    from: '2026-09-27T16:00:00.000Z',
    to: '2026-10-04T16:00:00.000Z',
    timezone: 'Asia/Shanghai',
  })
  expect(requests.filter((url) => url.pathname === '/api/tasks')).toEqual([])
  expect(requests.some((url) => url.pathname === '/api/tasks/task-1')).toBe(
    true
  )
  const facets = requests.find(
    (url) => url.pathname === '/api/task-workbench/facets'
  )!
  expect(Object.fromEntries(facets.searchParams)).toMatchObject({
    date: '2026-10-02',
    timezone: 'Asia/Shanghai',
  })
  await expectNoPageOverflow(page)
  await page.screenshot({
    path: `/tmp/flowspace-task-facets-qa/${info.project.name}.png`,
    fullPage: true,
  })
})

test('task project facets and active month or overdue scopes share the local date', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET') requests.push(new URL(request.url()))
  })
  await page.goto('/tasks')
  await expect(
    page.getByRole('tab', { name: '本周 12', exact: true })
  ).toBeVisible()
  await page
    .getByRole('combobox', { name: '按项目筛选' })
    .selectOption('personal')
  await expect(
    page.getByRole('tab', { name: '本周 4', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('tab', { name: '本月 7', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: '当前显示 1 项' })
  ).toBeVisible()
  const projectFacet = requests.find(
    (url) =>
      url.pathname === '/api/task-workbench/facets' &&
      url.searchParams.get('project_id') === 'personal'
  )!
  expect(Object.fromEntries(projectFacet.searchParams)).toEqual({
    date: '2026-10-02',
    timezone: 'Asia/Shanghai',
    project_id: 'personal',
  })

  await page.getByRole('tab', { name: '本月 7', exact: true }).click()
  await expect(page).toHaveURL(/view=month/)
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toBeVisible()
  await expect
    .poll(() =>
      requests
        .filter((url) => url.pathname === '/api/task-occurrences')
        .at(-1)
        ?.searchParams.get('to')
    )
    .toBe('2026-10-31T16:00:00.000Z')
  const month = requests
    .filter((url) => url.pathname === '/api/task-occurrences')
    .at(-1)!
  expect(Object.fromEntries(month.searchParams)).toMatchObject({
    scope: 'upcoming',
    project_id: 'personal',
    from: '2026-09-30T16:00:00.000Z',
    to: '2026-10-31T16:00:00.000Z',
    timezone: 'Asia/Shanghai',
  })

  await page.getByRole('tab', { name: /^已逾期/ }).click()
  await expect
    .poll(() =>
      requests
        .filter((url) => url.pathname === '/api/task-occurrences')
        .at(-1)
        ?.searchParams.get('scope')
    )
    .toBe('overdue')
  const overdue = requests
    .filter((url) => url.pathname === '/api/task-occurrences')
    .at(-1)!
  expect(Object.fromEntries(overdue.searchParams)).toMatchObject({
    scope: 'overdue',
    project_id: 'personal',
    from: '2026-10-01T16:00:00.000Z',
    timezone: 'Asia/Shanghai',
  })
  expect(requests.filter((url) => url.pathname === '/api/tasks')).toEqual([])
})

test('completed task view retains historical done facts and draft view loads only drafts', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET') requests.push(new URL(request.url()))
  })
  await page.route('**/api/task-occurrences?**', (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('execution_status') === 'done')
      return route.fulfill({
        json: {
          data: {
            occurrences: [
              {
                ...occurrence,
                id: 'historical-done',
                execution_status: 'done',
                planned_date: '2020-01-02',
              },
            ],
          },
        },
      })
    return route.fallback()
  })
  await page.goto('/tasks?view=completed')
  await expect(
    page.getByRole('tab', { name: '已完成 7', exact: true })
  ).toHaveAttribute('aria-selected', 'true')
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toBeVisible()
  await expect(page.getByLabel(`${title}执行状态`)).toHaveText('已完成')
  const completed = requests.find(
    (url) => url.pathname === '/api/task-occurrences'
  )!
  expect(Object.fromEntries(completed.searchParams)).toMatchObject({
    scope: 'all',
    execution_status: 'done',
  })
  expect(completed.searchParams.has('from')).toBe(false)
  expect(completed.searchParams.has('to')).toBe(false)

  requests.length = 0
  await page.getByRole('tab', { name: '草稿 2', exact: true }).click()
  await expect(
    page.getByRole('list', { name: '任务草稿' }).getByText('起草下周计划')
  ).toBeVisible()
  expect(
    requests.filter((url) => url.pathname === '/api/task-occurrences')
  ).toEqual([])
  const drafts = requests.filter((url) => url.pathname === '/api/tasks')
  expect(drafts).toHaveLength(1)
  expect(drafts[0].searchParams.get('lifecycle_status')).toBe('draft')
})

test('task facet failure preserves content while keeping badge totals unknown', async ({
  page,
}) => {
  await page.route('**/api/task-workbench/facets?**', (route) =>
    route.fulfill({
      status: 503,
      json: { error: { code: 'workspace_unavailable', message: 'offline' } },
    })
  )
  await page.goto('/tasks')
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: '视图计数暂时不可用，请稍后重试。' })
  ).toBeVisible()
  await expect(
    page.getByRole('tab', { name: '本周', exact: true })
  ).toHaveAttribute('aria-selected', 'true')
  await expect(
    page.getByRole('tab', { name: '本周 0', exact: true })
  ).toHaveCount(0)
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: '当前显示 1 项' })
  ).toBeVisible()
  await page.getByRole('tab', { name: '本月', exact: true }).click()
  await expect(page).toHaveURL(/view=month/)
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toBeVisible()
})

test('task completion refreshes authoritative facet counters', async ({
  page,
  isMobile,
}) => {
  await page.goto('/tasks')
  await expect(
    page.getByRole('tab', { name: '本周 12', exact: true })
  ).toBeVisible()
  await page.getByRole('listitem').filter({ hasText: title }).click()
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `执行详情：${title}`,
  })
  const refreshedFacets = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/task-workbench/facets'
  )
  await panel.getByRole('button', { name: '完成', exact: true }).click()
  await refreshedFacets
  if (await panel.isVisible()) {
    if (isMobile) await page.keyboard.press('Escape')
    else await panel.getByRole('button', { name: '关闭执行详情' }).click()
  }
  await expect(
    page.getByRole('tab', { name: '本周 11', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('tab', { name: '已完成 8', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toHaveCount(0)
})

test('home trusts aggregate counts and fetches only the selected occurrence scope', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET') requests.push(new URL(request.url()))
  })
  await page.goto('/')
  await expect(
    page.getByRole('button', { name: /今日待办\s*9\s*项/ })
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /本周安排\s*12\s*项/ })
  ).toBeVisible()
  await expect(
    page.getByRole('progressbar', { name: '个人事务完成进度' })
  ).toHaveAttribute('value', '25')
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toHaveCount(1)
  await expect(page.getByText(/显示前 1 项，共 9 项。/)).toBeVisible()
  await expect(
    page.getByRole('link', { name: '查看全部今日任务' })
  ).toHaveAttribute('href', '/tasks?view=today')
  await expect(
    page.getByRole('progressbar', { name: '日语学习完成进度' })
  ).toHaveCount(0)

  expect(
    requests.filter((url) =>
      ['/api/tasks', '/api/task-occurrences', '/api/notes'].includes(
        url.pathname
      )
    )
  ).toEqual([])
  expect(requests.filter((url) => url.pathname === '/api/projects')).toEqual([])
  expect(
    requests.filter((url) => url.pathname === '/api/tasks/task-1')
  ).toEqual([])
  const overview = requests.find(
    (url) => url.pathname === '/api/workspace/overview'
  )!
  expect(overview.searchParams.get('date')).toBe('2026-10-02')
  expect(overview.searchParams.get('timezone')).toBe('Asia/Shanghai')

  const weekRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname === '/api/task-occurrences'
  })
  await page.getByRole('button', { name: /本周安排/ }).click()
  await weekRequest
  await expect(page.getByRole('tab', { name: /^本周/ })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toHaveCount(1)
  expect(
    requests.filter((url) => url.pathname === '/api/task-occurrences')
  ).toHaveLength(1)
  expect(requests.filter((url) => url.pathname === '/api/tasks')).toEqual([])

  const definition = page.waitForRequest('**/api/tasks/task-1')
  await page.getByRole('listitem').filter({ hasText: title }).first().click()
  await definition
})

test('aggregate failure keeps unknown statistics separate from empty results', async ({
  page,
}) => {
  await page.route('**/api/workspace/overview?*', (route) =>
    route.fulfill({
      status: 503,
      json: {
        error: {
          code: 'workspace_unavailable',
          message: 'offline',
          retryable: true,
        },
      },
    })
  )
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: '我的工作台', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('alert').filter({ hasText: /工作台/ })
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /今日待办\s*0\s*项/ })
  ).toHaveCount(0)
  await expect(page.getByText('今天没有待办任务', { exact: true })).toHaveCount(
    0
  )
  await page
    .getByRole('navigation', { name: '工作台快捷入口' })
    .getByRole('link', { name: '项目中心', exact: true })
    .click()
  await expect(page).toHaveURL(/\/projects$/)
})

test('project cards use summaries without loading task or occurrence collections', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET') requests.push(new URL(request.url()))
  })
  await page.goto('/projects')
  await expect(page.getByRole('link', { name: '打开个人事务' })).toBeVisible()
  await expect(
    page.getByText('已完成 25% · 9 个待执行', { exact: true })
  ).toBeVisible()
  await expect(page.getByLabel('日语学习进度', { exact: true })).toHaveText(
    '持续进行 · 3 个待执行'
  )
  expect(
    requests.filter((url) =>
      ['/api/tasks', '/api/task-occurrences'].includes(url.pathname)
    )
  ).toEqual([])
  const summaries = requests.filter((url) => url.pathname === '/api/projects')
  expect(summaries).toHaveLength(1)
  expect(summaries[0].searchParams.get('include')).toBe('summary')
  expect(summaries[0].searchParams.get('date')).toBe('2026-10-02')
  expect(summaries[0].searchParams.get('timezone')).toBe('Asia/Shanghai')
})

test('a task outside the bounded home preview opens from a deep link and reloads', async ({
  page,
  isMobile,
}) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'GET')
      requests.push(new URL(request.url()).pathname)
  })
  await page.goto('/?occurrence_id=occurrence-outside-preview')
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `执行详情：${outsidePreviewTitle}`,
  })
  await expect(panel).toBeVisible()
  expect(requests).toContain('/api/task-occurrences/occurrence-outside-preview')
  expect(requests).toContain('/api/tasks/task-outside-preview')
  expect(requests).not.toContain('/api/tasks')
  expect(requests).not.toContain('/api/task-occurrences')
  await page.reload()
  await expect(panel).toBeVisible()
  await expect(page).toHaveURL(/occurrence_id=occurrence-outside-preview/)
})

test('completing an occurrence refreshes home counters and cached project summaries', async ({
  page,
  isMobile,
}) => {
  await page.goto('/projects')
  await expect(
    page.getByText('已完成 25% · 9 个待执行', { exact: true })
  ).toBeVisible()
  await page.getByRole('link', { name: '打开个人事务' }).click()
  await expect(page.getByLabel('项目进度 2/8', { exact: true })).toBeVisible()
  await page
    .getByRole('navigation', {
      name: isMobile ? '手机主导航' : '主导航',
      exact: true,
    })
    .getByRole('link', { name: '工作台', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: /今日待办\s*9\s*项/ })
  ).toBeVisible()
  await page.getByRole('listitem').filter({ hasText: title }).first().click()
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `执行详情：${title}`,
  })
  await expect(panel).toBeVisible()
  const refreshedOverview = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/workspace/overview'
  )
  await panel.getByRole('button', { name: '完成', exact: true }).click()
  await refreshedOverview
  await expect(
    page.getByRole('button', { name: /今日待办\s*8\s*项/ })
  ).toBeVisible()
  if (await panel.isVisible()) {
    if (isMobile) await page.keyboard.press('Escape')
    else await panel.getByRole('button', { name: '关闭执行详情' }).click()
  }
  const refreshedSummaries = page.waitForResponse((response) => {
    const url = new URL(response.url())
    return (
      url.pathname === '/api/projects' &&
      url.searchParams.get('include') === 'summary'
    )
  })
  await page
    .getByRole('navigation', { name: '工作台快捷入口' })
    .getByRole('link', { name: '项目中心', exact: true })
    .click()
  await refreshedSummaries
  await expect(
    page.getByText('已完成 38% · 8 个待执行', { exact: true })
  ).toBeVisible()
  await page.getByRole('link', { name: '打开个人事务' }).click()
  await expect(page.getByLabel('项目进度 3/8', { exact: true })).toBeVisible()
})

test('personal workspace shortcuts and recent notes open their existing pages', async ({
  page,
}, info) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: '我的工作台', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: '行动清单', exact: true })
  ).toBeVisible()
  await expect(
    page.getByRole('progressbar', { name: '个人事务完成进度' })
  ).toHaveAttribute('value', '25')

  for (const [label, path, heading] of [
    ['任务工作台', '/tasks', '任务'],
    ['项目中心', '/projects', '项目'],
    ['笔记库', '/notes', '笔记库'],
    ['日历安排', '/calendar', '日历'],
  ]) {
    const shortcuts = page.getByRole('navigation', { name: '工作台快捷入口' })
    await shortcuts.getByRole('link', { name: label, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(
      page.getByRole('heading', { name: heading, exact: true })
    ).toBeVisible()
    await page.goto('/')
  }

  const recent = page.getByRole('region', { name: '最近笔记' })
  const openNote = recent.getByRole('link', { name: `打开笔记${note.title}` })
  await openNote.scrollIntoViewIfNeeded()
  await expect(openNote).toBeInViewport()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('personal-workspace.png') })
  await openNote.click()
  await expect(page).toHaveURL(/\/editor\/note-1$/)
  await expect(page.getByPlaceholder('无标题', { exact: true })).toHaveValue(
    note.title
  )
  await page.reload()
  await expect(page.getByPlaceholder('无标题', { exact: true })).toHaveValue(
    note.title
  )
})

test('recent notes failure leaves workspace tasks and navigation available', async ({
  page,
}) => {
  await page.route('**/api/workspace/overview?*', (route) => {
    const snapshot = workspaceSnapshot()
    return route.fulfill({
      json: {
        data: {
          ...snapshot,
          partial: true,
          notes: {
            ...snapshot.notes,
            state: 'unavailable',
            items: null,
            error: { code: 'notes_unavailable', message: 'offline' },
          },
        },
      },
    })
  })
  await page.goto('/')

  const recent = page.getByRole('region', { name: '最近笔记' })
  await expect(recent.getByRole('alert')).toContainText(
    '最近笔记暂时不可用，请稍后重试。'
  )
  await expect(
    page.getByRole('listitem').filter({ hasText: title }).first()
  ).toBeVisible()
  await page
    .getByRole('navigation', { name: '工作台快捷入口' })
    .getByRole('link', { name: '任务工作台', exact: true })
    .click()
  await expect(page).toHaveURL(/\/tasks$/)
})

test('tablet desktop layout keeps shortcuts reachable with either sidebar width', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Desktop sidebar at a tablet-sized viewport')
  await page.setViewportSize({ width: 880, height: 1000 })
  await page.goto('/')

  const shortcuts = page.getByRole('navigation', { name: '工作台快捷入口' })
  async function expectUsableShortcuts() {
    for (const name of ['任务工作台', '项目中心', '笔记库', '日历安排']) {
      const link = shortcuts.getByRole('link', { name, exact: true })
      await expect(link).toBeVisible()
      await expect(link).toBeInViewport()
    }
    await expectNoPageOverflow(page)
  }

  await expectUsableShortcuts()
  await page.getByRole('button', { name: '收起侧边栏' }).click()
  await expectUsableShortcuts()
  await page.getByRole('button', { name: '展开侧边栏' }).click()
  await expectUsableShortcuts()
})

test('project directory opens the selected project and completes only today’s occurrence', async ({
  page,
  isMobile,
}) => {
  await page.goto('/')
  const directory = page.getByRole('region', { name: '我的项目' })
  const personal = directory.getByRole('link', { name: /个人事务/ })
  const navigationErrors: string[] = []
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /ErrorBoundary|Importing a module script failed/.test(message.text())
    )
      navigationErrors.push(message.text())
  })
  await personal.click()
  await expect(personal).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/projects\/personal$/)
  const today = page.getByRole('region', { name: '今天的任务' })
  // The directory is already mounted while the lazy detail route is loading.
  await expect(today.getByText(title, { exact: true })).toBeVisible()
  await page.reload()
  await expect(today.getByText(title, { exact: true })).toBeVisible()
  await expect(today.getByText('全天')).toBeVisible()
  await expectNoPageOverflow(page)
  await today.getByRole('button', { name: `完成${title}` }).click()
  await expect(today.getByText('今天没有待办任务')).toBeVisible()
  await expect(page.getByLabel('项目进度 3/8')).toBeVisible()
  if (!isMobile) {
    await page.getByRole('link', { name: '今天 8' }).click()
    await expect(page).toHaveURL(/view=today/)
    await expect(page.getByRole('link', { name: '收件箱 0' })).toHaveAttribute(
      'href',
      '/inbox'
    )
  }
  await directory.getByRole('link', { name: '新建项目' }).click()
  await expect(page.getByRole('textbox', { name: '项目名称' })).toBeVisible()
  await page.getByRole('button', { name: '关闭新建项目' }).click()
  await expect(page).toHaveURL(/\/projects$/)
  expect(navigationErrors).toEqual([])
})

test('desktop top navigation, project directory and account controls open the expected destinations', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Desktop navigation coverage')
  await page.goto('/')

  const navigation = page.getByRole('navigation', {
    name: '主导航',
    exact: true,
  })
  const destinations = [
    ['工作台', '/', '我的工作台'],
    ['任务', '/tasks', '任务'],
    ['项目', '/projects', '项目'],
    ['日历', '/calendar', '日历'],
    ['收件箱', '/inbox', '未整理'],
    ['笔记', '/notes', '笔记库'],
    ['搜索', '/search', '全局搜索'],
    ['每日总结', '/summary', '每日总结'],
  ] as const

  for (const [label, path, heading] of destinations) {
    if (['收件箱', '搜索', '每日总结'].includes(label)) {
      await navigation.getByRole('button', { name: '更多' }).click()
      await expect(
        navigation.getByRole('link', { name: '账号管理' })
      ).toHaveCount(0)
    }
    await navigation.getByRole('link', { name: label, exact: true }).click()
    await expect(page).toHaveURL(
      new RegExp(`${path === '/' ? '/$' : `${path}$`}`)
    )
    await expect(
      page.getByRole('heading', { name: heading, exact: true }).first()
    ).toBeVisible()
  }

  await navigation.getByRole('link', { name: '工作台' }).click()
  await page.getByRole('button', { name: '收起侧边栏' }).click()
  await expect(page.getByRole('button', { name: '展开侧边栏' })).toBeVisible()
  await page.getByRole('button', { name: '展开侧边栏' }).click()

  await page.getByRole('button', { name: '打开账号菜单' }).click()
  const accountMenu = page.getByRole('menu', { name: '账号菜单' })
  await expect(accountMenu.getByText('网页回归用户')).toBeVisible()
  await expect(
    accountMenu.getByText('web-regression@example.test')
  ).toBeVisible()
  await expect(
    accountMenu.getByRole('menuitem', { name: '用户设置' })
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(accountMenu).not.toBeVisible()
})

test('project list opens project details and primary controls show their panels', async ({
  page,
}) => {
  await page.goto('/projects')
  await page.getByRole('link', { name: '打开个人事务' }).click()

  await expect(page).toHaveURL(/\/projects\/personal$/)
  await expect(
    page.getByRole('heading', { name: '个人事务', exact: true })
  ).toBeVisible()
  await expect(page.getByText('Unexpected Application Error!')).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '个人事务', exact: true })
  ).toBeVisible()

  await page.getByRole('tab', { name: /^任务/ }).click()
  await expect(page.getByRole('heading', { name: title }).first()).toBeVisible()

  await page.getByRole('button', { name: '打开添加任务' }).click()
  await expect(page.getByRole('textbox', { name: '任务标题' })).toBeFocused()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '任务标题' })).toHaveCount(0)

  await page.getByRole('button', { name: '项目操作' }).click()
  await page.getByRole('menuitem', { name: /编辑项目信息/ }).click()
  const editDialog = page.getByRole('dialog', { name: '编辑项目信息' })
  await expect(
    editDialog.getByRole('textbox', { name: '项目名称' })
  ).toHaveValue('个人事务')
  await editDialog.getByRole('button', { name: '取消' }).click()
  await expect(editDialog).not.toBeVisible()

  await page.getByRole('button', { name: '完成项目' }).click()
  await expect(
    page.getByRole('dialog', { name: '处理未完成执行实例' })
  ).toBeVisible()
})

test('project tasks show one main status and reveal execution records on demand', async ({
  page,
  isMobile,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/projects/personal')
  const tasks = page.getByRole('list', { name: '项目任务', exact: true })
  await expect(tasks.getByLabel(`${title}任务状态`)).toHaveText('进行中')
  await expect(tasks.getByText('定义：进行中')).toHaveCount(0)
  await expect(tasks.getByLabel('执行状态：未开始')).toHaveCount(0)
  await expect(tasks.getByText('1 次执行')).toBeVisible()
  await page.screenshot({ path: info.outputPath('project-task-list.png') })
  await tasks.getByRole('heading', { name: title }).click()
  await expect(page.getByText('近期日程', { exact: true })).toHaveCount(0)

  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `任务定义：${title}`,
  })
  const records = panel.getByRole('button', { name: '执行记录（1）' })
  await expect(records).toHaveAttribute('aria-expanded', 'false')
  await expect(panel.getByLabel('执行状态：未开始')).toHaveCount(0)
  await records.click()
  await expect(records).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.getByText('本次执行', { exact: true })).toBeVisible()
  await expect(panel.getByLabel('执行状态：未开始')).toBeVisible()
  await expect(page).toHaveURL(/execution_records=1/)
  await page.reload()
  await expect(records).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.getByLabel('执行状态：未开始')).toBeVisible()
  await records.focus()
  await page.keyboard.press('Enter')
  await expect(records).toHaveAttribute('aria-expanded', 'false')
  await expectNoPageOverflow(page)
  await page.screenshot({
    path: info.outputPath('project-task-status-collapsed.png'),
  })
  await panel.getByRole('button', { name: '关闭任务定义' }).click()
  await expect(page.getByText('近期日程', { exact: true })).toBeVisible()
  await tasks.getByRole('button', { name: `查看${title}的执行记录` }).click()
  await expect(records).toHaveAttribute('aria-expanded', 'true')
  await expect(panel.getByLabel('执行状态：未开始')).toBeVisible()
  await panel.getByLabel('执行状态：未开始').scrollIntoViewIfNeeded()
  await expectNoPageOverflow(page)
  await page.screenshot({
    path: info.outputPath('project-task-execution-records.png'),
  })
  expect(errors).toEqual([])
})

test('project task completion can be retried and refreshes task status and progress', async ({
  page,
  isMobile,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const completeURL = '**/api/task-occurrences/occurrence-1/complete'
  await page.route(
    completeURL,
    (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: 'unavailable', message: 'try again' } },
      }),
    { times: 1 }
  )
  await page.goto('/projects/personal')
  await expect(page).toHaveTitle('FlowSpace')
  await expect(page.getByRole('heading', { name: '个人事务' })).toBeVisible()
  const tasks = page.getByRole('list', { name: '项目任务', exact: true })
  const status = tasks.getByLabel(`${title}任务状态`)
  await expect(status).toHaveText('进行中')
  await expect(page.getByLabel('项目进度 2/8', { exact: true })).toBeVisible()

  await tasks.getByRole('heading', { name: title }).click()
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `任务定义：${title}`,
  })
  const complete = panel.getByRole('button', { name: '完成任务', exact: true })
  await expect(complete).toBeEnabled()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('project-task-complete.png') })
  await complete.click()
  await expect(panel.getByRole('alert')).toHaveText('完成任务失败，请稍后重试。')
  await expect(complete).toBeEnabled()

  const response = page.waitForResponse(completeURL)
  await complete.click()
  const result = await response
  expect(result.ok()).toBe(true)
  expect(result.request().postDataJSON()).toEqual({
    expected_task_revision: 1,
    expected_schedule_revision: 1,
    expected_occurrence_revisions: { 'occurrence-1': 1 },
  })
  await expect(complete).toHaveCount(0)
  await expect(panel.getByRole('alert')).toHaveCount(0)
  await panel.getByRole('button', { name: '执行记录（1）' }).click()
  await expect(panel.getByLabel('执行状态：已完成')).toBeVisible()
  await panel.getByRole('button', { name: '关闭任务定义' }).click()
  await expect(status).toHaveText('已完成')
  await expect(page.getByLabel('项目进度 3/8', { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('project-task-completed.png') })

  await page.reload()
  await expect(status).toHaveText('已完成')
  await expect(page.getByLabel('项目进度 3/8', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('desktop pages keep navigation and content usable at laptop and wide widths', async ({
  page,
  isMobile,
}, info) => {
  test.skip(isMobile, 'Desktop layout coverage')
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [path, heading, filename] of [
      ['/', '我的工作台', 'today'],
      ['/tasks', '任务', 'tasks'],
      ['/notes', '笔记库', 'notes'],
      ['/calendar', '日历', 'calendar'],
    ]) {
      await page.goto(path)
      await expect(
        page.getByRole('heading', { name: heading, exact: true })
      ).toBeVisible()
      if (path === '/') {
        await expect(
          page.getByRole('button', { name: /今日待办\s*9\s*项/ })
        ).toBeVisible()
        await expect(
          page.getByRole('link', { name: '查看全部项目' })
        ).toBeVisible()
      }
      if (path === '/notes')
        await expect(
          page.getByRole('heading', { name: '产品反馈记录' })
        ).toBeVisible()
      if (path === '/calendar') {
        await expect(
          page.getByRole('combobox', { name: '显示时区' })
        ).toBeVisible()
        await expect(page.getByText('正在更新…')).not.toBeVisible()
      }
      await expectNoPageOverflow(page)
      await page.screenshot({
        path: info.outputPath(`desktop-${filename}-${width}.png`),
      })
    }
  }
})

test('search links to the right project and review controls stay usable on every device', async ({
  page,
}, info) => {
  await page.goto('/search')
  const search = page.getByRole('searchbox', { name: '全局搜索' })
  await expect(search).toBeFocused()
  await search.fill('反馈')
  await search.press('Enter')
  await expect(page).toHaveURL(/q=/)
  const tabs = page.getByRole('tablist', { name: '结果类型' })
  await tabs.getByRole('tab', { name: '任务', exact: true }).click()
  await expect(
    page.getByRole('button', { name: `打开任务${title}` })
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: '打开项目个人事务' })
  ).toHaveCount(0)
  await tabs.getByRole('tab', { name: '项目', exact: true }).click()
  await search.fill('个人')
  await search.press('Enter')
  await expect(
    page.getByRole('button', { name: '打开项目个人事务' })
  ).toBeVisible()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('workspace-search.png') })
  await page.getByRole('button', { name: '打开项目个人事务' }).click()
  await expect(page).toHaveURL(/\/projects\/personal$/)
  await expect(page.locator('#project-detail-heading')).toHaveText('个人事务')

  await page.goto('/inbox')
  await expect(
    page.getByRole('heading', { name: '未整理', exact: true })
  ).toBeVisible()
  await page.getByRole('button', { name: /^进行中/ }).click()
  await expect(page.getByRole('button', { name: /^进行中/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expectNoPageOverflow(page)

  await page.goto('/summary')
  await expect(
    page.getByRole('heading', { name: '每日总结', exact: true })
  ).toBeVisible()
  const month = page.getByRole('button', { name: '本月', exact: true })
  await month.click()
  await expect(month).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/from=2026-10-01/)
  await expect(
    page.getByRole('button', { name: /完成网页回归检查/ })
  ).toBeVisible()
  await expectNoPageOverflow(page)
  await page.getByRole('button', { name: '查看笔记库' }).click()
  await expect(page).toHaveURL(/\/notes$/)
  await expect(page.getByRole('heading', { name: '笔记库' })).toBeVisible()
})

test('planning overview links, keyboard tabs and task filters stay in sync with the URL', async ({
  page,
}, info) => {
  await page.goto('/')
  const weekMetric = page.getByRole('button', { name: /本周安排/ })
  await weekMetric.click()
  await expect(page).toHaveURL(/\?view=week$/)
  await expect(weekMetric).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('tab', { name: /^本周/ })).toHaveAttribute(
    'aria-selected',
    'true'
  )

  await page.getByRole('link', { name: /还没安排的任务/ }).click()
  await expect(page).toHaveURL(/\/tasks\?view=unscheduled$/)
  const unscheduled = page.getByRole('tab', { name: /^无日期/ })
  const recurring = page.getByRole('tab', { name: /^重复/ })
  await expect(unscheduled).toHaveAttribute('aria-selected', 'true')
  await unscheduled.focus()
  await page.keyboard.press('ArrowRight')
  await expect(recurring).toBeFocused()
  await expect(unscheduled).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/tasks\?view=recurring$/)
  await expect(recurring).toHaveAttribute('aria-selected', 'true')
  await page.goBack()
  await expect(unscheduled).toHaveAttribute('aria-selected', 'true')

  const project = page.getByRole('combobox', { name: '按项目筛选' })
  const priority = page.getByRole('combobox', { name: '按优先级筛选' })
  await project.selectOption('learning')
  await expect(page.getByText('没有符合筛选条件的任务')).toBeVisible()
  await priority.selectOption('2')
  await expect(page).toHaveURL(/project=learning&priority=2/)
  await expect(page.getByText('没有符合筛选条件的任务')).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: '当前显示 0 项' })
  ).toBeVisible()
  await page.reload()
  await expect(project).toHaveValue('learning')
  await expect(priority).toHaveValue('2')

  await page.getByRole('button', { name: '清除筛选' }).click()
  await expect(page).toHaveURL(/\/tasks\?view=unscheduled$/)
  await expect(project).toBeFocused()
  await expect(project).toHaveValue('')
  await expect(priority).toHaveValue('')
  await expect(
    page.getByRole('listitem').filter({ hasText: title })
  ).toBeVisible()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('tasks.png') })
})

test('responsive navigation, task details, focus return and calendar editing', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/')
  const row = page.getByRole('listitem').filter({ hasText: title }).first()
  await expect(row).toBeVisible()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('today.png') })
  await row.click()
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `执行详情：${title}`,
  })
  await expect(panel).toBeVisible()
  await page.screenshot({ path: info.outputPath('task-detail.png') })
  if (isMobile) {
    await expect(page.locator('dialog')).toHaveJSProperty('open', true)
    await page.keyboard.press('Escape')
    await expect(panel).not.toBeVisible()
    await expect(row).toBeFocused()
  } else await panel.getByRole('button', { name: '关闭执行详情' }).click()

  if (isMobile) {
    await page.getByRole('button', { name: '更多导航' }).click()
    const menu = page.getByRole('dialog', { name: '全部功能' })
    await expect(menu.getByRole('link', { name: '账号管理' })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath('navigation.png') })
    await menu.getByRole('link', { name: '项目', exact: true }).click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(menu).not.toBeVisible()
    await expectNoPageOverflow(page)
  }
  await page
    .getByRole('navigation', {
      name: isMobile ? '手机主导航' : '主导航',
      exact: true,
    })
    .getByRole('link', { name: '日历', exact: true })
    .click()
  if (isMobile)
    await expect(
      page.getByRole('button', { name: '清单', exact: true })
    ).toHaveAttribute('aria-pressed', 'true')
  else await page.getByRole('button', { name: '清单', exact: true }).click()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('calendar.png') })
  await page.getByRole('button', { name: `编辑日程：${title}` }).click()
  await expect(
    page.getByRole('dialog', { name: `编辑日程：${title}` })
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('dialog', { name: `编辑日程：${title}` })
  ).not.toBeVisible()
})

test('capture starts empty, keeps focus contained, and confirms successful creation', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '快速捕获', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '快速捕获任务', exact: true })
  const input = dialog.getByRole('textbox', { name: '快速捕获任务标题' })
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(dialog.getByRole('button', { name: '创建任务' })).toBeDisabled()
  await input.fill('准备明天的项目评审')
  await page.screenshot({ path: info.outputPath('capture.png') })
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab')
  expect(
    await dialog.evaluate((el) => el.contains(document.activeElement))
  ).toBe(true)
  const request = page.waitForRequest(
    (req) => req.url().endsWith('/api/tasks') && req.method() === 'POST'
  )
  await dialog.getByRole('button', { name: '创建任务' }).click()
  // Smart parsing (QCAP-01) strips the recognized “明天” token from the
  // submitted title and fills the schedule instead.
  const createdBody = (await request).postDataJSON()
  expect(createdBody.title).toBe('准备的项目评审')
  expect(createdBody).toMatchObject({ project_id: 'inbox' })
  // The browser clock is pinned by fixtureAPI (see setFixedTime there), so the
  // parser resolves “明天” against that date, not the real system clock.
  // Derive the expected value from the browser’s own clock to stay anchored.
  const tomorrowKey = await page.evaluate(() => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    return `${tomorrow.getFullYear()}-${String(
      tomorrow.getMonth() + 1
    ).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
  })
  expect(createdBody.schedule?.starts_on).toBe(tomorrowKey)
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('status')).toHaveText('任务已添加到「收件箱」')
  if (isMobile) {
    await page
      .getByRole('navigation', { name: '手机主导航' })
      .getByRole('link', { name: '笔记' })
      .click()
    await expect(page.getByRole('heading', { name: '笔记库' })).toBeVisible()
    await expectNoPageOverflow(page)
    await page.screenshot({ path: info.outputPath('notes.png') })
  } else {
    await page.keyboard.press('ControlOrMeta+k')
    await expect(
      page.getByRole('textbox', { name: '搜索笔记、任务、日程' })
    ).toBeFocused()
  }
})

test('task failure stays visible inside the detail panel', async ({
  page,
  isMobile,
}) => {
  await page.route('**/api/task-occurrences/occurrence-1/complete', (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: 'FAILED', message: 'offline' } },
    })
  )
  await page.goto('/')
  await page.getByRole('listitem').filter({ hasText: title }).first().click()
  const panel = page.getByRole(isMobile ? 'dialog' : 'complementary', {
    name: `执行详情：${title}`,
  })
  await panel.getByRole('button', { name: '完成', exact: true }).click()
  await expect(panel.getByRole('alert')).toContainText('任务操作失败')
})

test('small screens keep navigation and long forms reachable', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: '我的工作台', exact: true })
  ).toBeVisible()
  await expectNoPageOverflow(page)
  await page.getByRole('button', { name: '快速捕获', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '快速捕获任务', exact: true })
  await dialog
    .getByRole('textbox', { name: '快速捕获任务标题' })
    .fill('安排评审')
  await dialog
    .getByRole('combobox', { name: '任务安排方式' })
    .selectOption('time_block')
  await page.setViewportSize({ width: 320, height: 360 })
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)
  ).toBeLessThanOrEqual(1)
  const submit = dialog.getByRole('button', { name: '创建任务' })
  await submit.scrollIntoViewIfNeeded()
  await expect(submit).toBeInViewport()
  await page.screenshot({ path: info.outputPath('small-form.png') })
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 320, height: 568 })
  await page
    .getByRole('navigation', { name: '手机主导航' })
    .getByRole('link', { name: '笔记' })
    .click()
  await expect(page.getByRole('heading', { name: '笔记库' })).toBeVisible()
  await expectNoPageOverflow(page)
  await page.screenshot({ path: info.outputPath('small-notes.png') })
  const topbar = await page.getByRole('banner').boundingBox()
  const actions = await page
    .getByRole('button', { name: '新建笔记' })
    .boundingBox()
  expect(actions!.y).toBeGreaterThanOrEqual(topbar!.y + topbar!.height)
  await expect(
    page.getByRole('button', { name: '筛选笔记 全部笔记' })
  ).toHaveAttribute('aria-expanded', 'false')
  await page.locator('.note-library-select').first().click()
  const preview = page.getByRole('dialog', { name: '笔记预览：产品反馈记录' })
  await expect(preview).toBeVisible()
  await preview.getByRole('button', { name: '关闭笔记预览' }).click()
  await expect(preview).not.toBeVisible()
})

test('changes the weekly meeting time and schedules an existing undated task on Wednesday', async ({
  page,
  isMobile,
}, info) => {
  await page.goto('/calendar')
  const week = page.getByRole('button', { name: '周', exact: true })
  await week.click()
  const meeting = page.getByRole('button', {
    name: /编辑日程：每周例会.*09:00/,
  })
  await meeting.click()
  const editor = page.getByRole('dialog', { name: '编辑日程：每周例会' })
  await editor.getByRole('radio', { name: '本次及以后' }).check()
  await expect(editor.getByText(/保留原重复规则/)).toBeVisible()
  await editor.getByLabel('开始时间').fill('10:00')
  const seriesRequest = page.waitForRequest((request) =>
    request.url().includes('/schedule/this-and-following')
  )
  await editor.getByRole('button', { name: '保存日程' }).click()
  expect((await seriesRequest).postDataJSON()).toEqual({
    expected_task_revision: 1,
    expected_schedule_revision: 1,
    effective_from: planningDate,
    timing: {
      timing_type: 'time_block',
      local_start_time: '10:00',
      duration_minutes: 60,
    },
  })
  await expect(
    page.getByRole('button', { name: /编辑日程：每周例会.*10:00/ })
  ).toBeVisible()
  await page.getByRole('button', { name: '下一周' }).click()
  await expect(
    page.getByRole('button', { name: /编辑日程：每周例会.*10月7日 10:00/ })
  ).toBeVisible()
  await page.getByRole('button', { name: '上一周' }).click()

  await page.getByRole('button', { name: '待安排', exact: true }).click()
  const pending = page.getByRole('button', { name: '安排到：准备评审材料' })
  await expect(pending).toBeVisible()
  const slot = page.getByRole('button', { name: '新增日程：9月30日 14:30' })
  if (isMobile) {
    await pending.click()
  } else {
    await pending.dragTo(slot)
  }
  const taskEditor = page.getByRole('dialog', {
    name: '编辑日程：准备评审材料',
  })
  if (isMobile) {
    await taskEditor.getByLabel('计划日期').fill(planningDate)
    await taskEditor.getByLabel('开始时间').fill('14:30')
  }
  await expect(taskEditor.getByLabel('计划日期')).toHaveValue(planningDate)
  await expect(taskEditor.getByLabel('开始时间')).toHaveValue('14:30')
  const occurrenceRequest = page.waitForRequest((request) =>
    request.url().includes('/schedule/only-this')
  )
  await taskEditor.getByRole('button', { name: '保存日程' }).click()
  expect((await occurrenceRequest).postDataJSON().timing).toEqual({
    timing_type: 'time_block',
    timezone: 'Asia/Shanghai',
    planned_date: planningDate,
    local_start_time: '14:30',
    duration_minutes: 30,
  })
  const scheduled = page.getByRole('button', {
    name: /编辑日程：准备评审材料.*9月30日 14:30/,
  })
  await expect(scheduled).toBeVisible()
  await expect(pending).toHaveCount(0)
  await scheduled.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('calendar-p1.png') })
})

function collectProjectErrors(
  page: Page,
  device: string,
  expectConflict = false
) {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (msg) => {
    if (
      ['warning', 'error'].includes(msg.type()) &&
      !(expectConflict && /Failed to load resource.*409/.test(msg.text())) &&
      // WebKit ignores the Chromium-only keyboard resize hint in index.html.
      !(
        device === 'iphone' &&
        msg.text() ===
          'Viewport argument key "interactive-widget" not recognized and ignored.'
      )
    )
      issues.push(msg.text())
  })
  return issues
}

test('project batch selection previews changes and retries only the conflicting task', async ({
  page,
}, info) => {
  const issues = collectProjectErrors(page, info.project.name, true)
  const rows = [
    { ...task },
    { ...task, id: 'weekly', title: '每周整理读书笔记', priority: 0 },
    { ...task, id: 'report', title: '补充项目复盘材料', priority: 2 },
    {
      ...task,
      id: 'finished',
      title: '确认本周会议纪要',
      lifecycle_status: 'completed',
    },
  ]
  const writes: unknown[] = []
  await page.route('**/api/task-occurrences?**', async (route) => {
    if (
      new URL(route.request().url()).searchParams.get('project_id') !==
      'personal'
    )
      return route.fallback()
    return route.fulfill({
      json: {
        data: {
          occurrences: rows.map((row, index) => ({
            ...occurrence,
            id: 'instance-' + index,
            task_id: row.id,
            title: row.title,
            recurring: index === 1,
            planned_date: '2026-10-03',
            execution_status: index === 3 ? 'done' : 'open',
          })),
        },
      },
    })
  })
  await page.route('**/api/tasks**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (
      url.pathname === '/api/tasks' &&
      url.searchParams.get('project_id') === 'personal'
    )
      return route.fulfill({ json: { data: { tasks: rows } } })
    if (req.method() === 'GET') return route.fallback()
    const row = rows.find((entry) => url.pathname === '/api/tasks/' + entry.id)!
    const body = req.postDataJSON()
    writes.push([row.id, req.method(), body])
    row.revision++
    if (row.id === 'weekly' && row.revision === 2)
      return route.fulfill({
        status: 409,
        json: { error: { code: 'revision_conflict' } },
      })
    row.priority = body.priority
    return route.fulfill({ json: { data: { task: row } } })
  })
  await page.goto('/projects/personal')
  await expect(page).toHaveURL(/\/projects\/personal$/)
  await expect(page).toHaveTitle(/FlowSpace/)
  await expect(
    page.getByRole('heading', { name: '个人事务', exact: true })
  ).toBeVisible()
  const list = page.getByRole('list', { name: '项目任务', exact: true })
  const enter = list.getByRole('button', { name: '批量操作', exact: true })
  const all = list.getByRole('checkbox', { name: '全选' })
  const more = list.getByRole('combobox', { name: '更多批量操作' })
  const modal = page.getByRole('dialog')
  await enter.scrollIntoViewIfNeeded()
  await page.screenshot({
    animations: 'disabled',
    scale: 'css',
    path: info.outputPath('batch-start.png'),
  })
  await enter.click()
  await expect(
    list.getByRole('button', { name: '完成', exact: true })
  ).toBeDisabled()
  await list.getByRole('heading', { name: title }).click()
  await expect(all).toHaveJSProperty('indeterminate', true)
  await all.check()
  await expect(list.getByText('已选 4 项')).toBeVisible()
  await list.getByRole('button', { name: '完成', exact: true }).click()
  await expect(modal.getByText('可处理 2 项，跳过 2 项')).toBeVisible()
  await expect(modal.getByText(/跳过 · 请在执行记录中逐次完成/)).toBeVisible()
  await page.screenshot({
    animations: 'disabled',
    scale: 'css',
    path: info.outputPath('batch-complete.png'),
  })
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  await more.selectOption('delete')
  await expect(
    modal.getByRole('button', { name: '确认永久删除' })
  ).toBeDisabled()
  await modal.getByRole('checkbox').check()
  await expect(
    modal.getByRole('button', { name: '确认永久删除' })
  ).toBeEnabled()
  await modal.getByRole('button', { name: '返回' }).click()
  await page.getByRole('tab', { name: /^任务/ }).click()
  await expect(enter).toBeVisible()
  await enter.click()
  await list.getByRole('button', { name: '仅选未完成' }).click()
  await expect(list.getByText('已选 3 项')).toBeVisible()
  await expect(
    list.getByRole('button', { name: '完成', exact: true })
  ).toBeEnabled()
  await expect(
    list.getByRole('checkbox', { name: '选择确认本周会议纪要' })
  ).not.toBeChecked()
  if (info.project.name === 'desktop') {
    const rows = list.getByRole('listitem')
    await rows.last().hover()
    await expect(rows.last()).toHaveCSS('box-shadow', 'none')
    await expect(rows.first()).not.toHaveCSS('box-shadow', 'none')
    const selectedColor = await rows
      .first()
      .evaluate((row) => getComputedStyle(row).backgroundColor)
    await expect(rows.last()).not.toHaveCSS('background-color', selectedColor)
  }
  await expectNoPageOverflow(page)
  await page.screenshot({
    animations: 'disabled',
    scale: 'css',
    path: info.outputPath('batch-selection.png'),
  })
  await list.getByRole('button', { name: '移动' }).click()
  const target = modal.getByRole('combobox', { name: '目标项目' })
  await expect(target.getByRole('option')).toHaveCount(2)
  await target.selectOption('learning')
  await expect(modal.getByText('可处理 3 项，跳过 0 项')).toBeVisible()
  await modal.getByRole('button', { name: '返回' }).click()
  await list.getByRole('button', { name: '优先级' }).click()
  await modal.getByRole('combobox', { name: '优先级' }).selectOption('2')
  await expect(modal.getByText('可处理 2 项，跳过 1 项')).toBeVisible()
  await page.screenshot({
    animations: 'disabled',
    scale: 'css',
    path: info.outputPath('batch-priority.png'),
  })
  expect(writes).toEqual([])
  const apply = modal.getByRole('button', { name: '确认修改优先级' })
  await apply.click()
  await expect(list.getByRole('alert')).toContainText(
    '成功 1 项，跳过 1 项，失败 1 项'
  )
  await expect(list.getByRole('alert')).toContainText('任务有更新')
  await expect(list.getByText('已选 1 项')).toBeVisible()
  await expect(
    list.getByRole('checkbox', { name: '选择每周整理读书笔记' })
  ).toBeChecked()
  await list.getByRole('button', { name: '重试失败项' }).click()
  await expect(modal.getByRole('combobox')).toHaveValue('2')
  await apply.click()
  await expect(list.getByRole('status')).toContainText(
    '批量修改优先级 · 成功 1 项'
  )
  const patch = {
    expected_task_revision: 1,
    expected_schedule_revision: 1,
    priority: 2,
  }
  expect(writes).toEqual([
    ['task-1', 'PATCH', patch],
    ['weekly', 'PATCH', patch],
    ['weekly', 'PATCH', { ...patch, expected_task_revision: 2 }],
  ])
  await expect(list.getByText('高优先级')).toHaveCount(3)
  await expect(enter).toBeVisible()
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  await expect(page.getByText('Unexpected Application Error!')).toHaveCount(0)
  await expectNoPageOverflow(page)
  expect(issues).toEqual([])
})

test('project batch completion refreshes progress and returns to single-task mode', async ({
  page,
}) => {
  await page.goto('/projects/personal')
  const list = page.getByRole('list', { name: '项目任务', exact: true })
  const enter = list.getByRole('button', { name: '批量操作', exact: true })
  await expect(page.getByLabel('项目进度 2/8', { exact: true })).toBeVisible()
  await enter.click()
  await list.getByRole('checkbox', { name: '选择' + title }).check()
  await page.keyboard.press('Escape')
  await expect(enter).toBeVisible()
  await enter.click()
  await list.getByRole('checkbox', { name: '全选' }).check()
  await list.getByRole('button', { name: '完成', exact: true }).click()
  await page.getByRole('button', { name: '确认完成', exact: true }).click()
  await expect(list.getByRole('status')).toContainText('批量完成 · 成功 1 项')
  await expect(list.getByLabel(title + '任务状态')).toHaveText('已完成')
  await expect(page.getByLabel('项目进度 3/8', { exact: true })).toBeVisible()
  await list.getByRole('button', { name: '关闭批量操作结果' }).click()
  await expect(enter).toBeVisible()
  await list.getByRole('heading', { name: title }).click()
  await expect(page).toHaveURL(/task_id=task-1/)
})

test('project task status filter persists across tabs and scopes selection to visible tasks', async ({
  page,
}, info) => {
  const rows = [
    { ...task, title: '整理本周产品反馈' },
    { ...task, id: 'review', title: '复核新版项目页布局' },
    { ...task, id: 'plan', title: '起草下周计划', lifecycle_status: 'draft' },
    {
      ...task,
      id: 'meeting',
      title: '确认会议纪要',
      lifecycle_status: 'completed',
    },
    {
      ...task,
      id: 'notes',
      title: '更新项目文档',
      lifecycle_status: 'completed',
    },
    {
      ...task,
      id: 'testing',
      title: '安排下一轮测试',
      lifecycle_status: 'paused',
    },
    {
      ...task,
      id: 'archive',
      title: '整理旧版需求',
      lifecycle_status: 'archived',
    },
    {
      ...task,
      id: 'cancelled',
      title: '预订评审会议室',
      lifecycle_status: 'cancelled',
    },
  ]
  const errors = collectProjectErrors(page, info.project.name)
  await page.route('**/api/tasks?**', async (route) => {
    if (
      new URL(route.request().url()).searchParams.get('project_id') !==
      'personal'
    )
      return route.fallback()
    return route.fulfill({ json: { data: { tasks: rows } } })
  })
  await page.goto('/projects/personal')
  await expect(page).toHaveTitle('FlowSpace')
  const list = page.getByRole('list', { name: '项目任务', exact: true })
  const filters = list.getByRole('group', { name: '按任务状态筛选' })
  const unfinished = filters.getByRole('button', { name: '未完成 4' })
  await unfinished.click()
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await expect(page.getByLabel('项目进度 2/8', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: '任务', exact: true }).click()
  await expect(page).toHaveURL(/task_status=unfinished/)
  await page.reload()
  await expect(unfinished).toHaveAttribute('aria-pressed', 'true')
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await expectNoPageOverflow(page)
  await page.screenshot({
    path: info.outputPath('filter.png'),
    animations: 'disabled',
    scale: 'css',
  })
  const batch = list.getByRole('button', { name: '批量操作', exact: true })
  await batch.click()
  const all = list.getByRole('checkbox', { name: '全选' })
  await all.check()
  await expect(list.getByText('已选 4 项')).toBeVisible()
  await filters.getByRole('button', { name: '已完成 2' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await batch.click()
  await expect(list.getByText('已选 0 项')).toBeVisible()
  await all.check()
  await expect(list.getByText('已选 2 项')).toBeVisible()
  await list.getByRole('button', { name: '优先级' }).click()
  const review = page.getByRole('dialog')
  await expect(review.getByRole('listitem')).toHaveCount(2)
  await expect(review.getByText('确认会议纪要')).toBeVisible()
  await expect(review.getByText('更新项目文档')).toBeVisible()
  await review.getByRole('button', { name: '返回' }).click()
  await filters.getByRole('button', { name: '全部 8' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(8)
  await expect(page).not.toHaveURL(/task_status=/)
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('project task status filter updates after batch completion and offers a reset', async ({
  page,
}) => {
  await page.goto('/projects/personal?section=tasks&task_status=active')
  const list = page.getByRole('list', { name: '项目任务', exact: true })
  await expect(list.getByRole('button', { name: '进行中 1' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await list.getByRole('button', { name: '批量操作', exact: true }).click()
  await list.getByRole('checkbox', { name: '全选' }).check()
  await list.getByRole('button', { name: '完成', exact: true }).click()
  await page.getByRole('button', { name: '确认完成', exact: true }).click()
  await expect(list.getByText('暂无“进行中”任务')).toBeVisible()
  await expect(list.getByRole('button', { name: '已完成 1' })).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(0)
  await expect(list.getByText('项目还没有任务')).toHaveCount(0)
  await list.getByRole('button', { name: '查看全部任务' }).click()
  await expect(list.getByLabel(title + '任务状态')).toHaveText('已完成')
  await expectNoPageOverflow(page)
})
