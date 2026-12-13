import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  TaskDomainAPIError,
  TaskDomainRevisionConflictError,
} from '../api/taskDomain'
import * as notesApi from '../api/notes'
import * as roadmapHooks from '../hooks/useRoadmapV2'
import * as taskHooks from '../hooks/useTaskDomain'
import * as workspaceHooks from '../hooks/useWorkspace'
import { createWorkspaceQueryParams } from '../api/workspace'
import type { ProjectSummary, ProjectWithSummary } from '../api/workspace'
import ProjectDetail from './ProjectDetail'

vi.mock('../hooks/useTaskDomain')
vi.mock('../hooks/useWorkspace')
vi.mock('../hooks/useRoadmapV2')
vi.mock('../api/notes')

const createTask = vi.fn()
const activateProject = vi.fn()
const completeProject = vi.fn()
const completeOccurrence = vi.fn()
const cancelTask = vi.fn()
const publishTask = vi.fn()
const updateTask = vi.fn()
const generateRoadmap = vi.fn()
const updateProject = vi.fn()
const archiveProject = vi.fn()
const deleteProject = vi.fn()
const rescheduleThisAndFollowing = vi.fn()

describe('Project detail v2', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(workspaceHooks.useProjectOverview).mockReturnValue({
      data: { project },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof workspaceHooks.useProjectOverview>)
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [taskDefinition],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [openOccurrence],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    vi.mocked(taskHooks.useCreateTaskMutation).mockReturnValue({
      mutateAsync: createTask,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useCreateTaskMutation>)
    vi.mocked(taskHooks.useActivateProjectMutation).mockReturnValue({
      mutateAsync: activateProject,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useActivateProjectMutation>)
    vi.mocked(taskHooks.useCompleteProjectMutation).mockReturnValue({
      mutateAsync: completeProject,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useCompleteProjectMutation>)
    vi.mocked(taskHooks.useCompleteOccurrenceMutation).mockReturnValue({
      mutateAsync: completeOccurrence,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useCompleteOccurrenceMutation>)
    vi.mocked(taskHooks.useUpdateProjectMutation).mockReturnValue({
      mutateAsync: updateProject,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useUpdateProjectMutation>)
    vi.mocked(taskHooks.useArchiveProjectMutation).mockReturnValue({
      mutateAsync: archiveProject,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useArchiveProjectMutation>)
    vi.mocked(taskHooks.useDeleteProjectMutation).mockReturnValue({
      mutateAsync: deleteProject,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useDeleteProjectMutation>)
    vi.mocked(taskHooks.useCancelTaskMutation).mockReturnValue({
      mutateAsync: cancelTask,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.useCancelTaskMutation>)
    vi.mocked(taskHooks.useUpdateTaskDefinitionMutation).mockReturnValue({
      mutateAsync: updateTask,
      isPending: false,
    } as unknown as ReturnType<
      typeof taskHooks.useUpdateTaskDefinitionMutation
    >)
    vi.mocked(taskHooks.useProjects).mockReturnValue({
      data: [
        project,
        { ...project, id: 'project-2', name: '后续项目', kind: 'standard' },
      ],
      isLoading: false,
    } as unknown as ReturnType<typeof taskHooks.useProjects>)
    vi.mocked(taskHooks.usePublishTaskMutation).mockReturnValue({
      mutateAsync: publishTask,
      isPending: false,
    } as unknown as ReturnType<typeof taskHooks.usePublishTaskMutation>)
    vi.mocked(taskHooks.usePauseTaskMutation).mockReturnValue(
      idleMutation() as ReturnType<typeof taskHooks.usePauseTaskMutation>
    )
    vi.mocked(taskHooks.useResumeTaskMutation).mockReturnValue(
      idleMutation() as ReturnType<typeof taskHooks.useResumeTaskMutation>
    )
    vi.mocked(taskHooks.useRestoreTaskMutation).mockReturnValue(
      idleMutation() as ReturnType<typeof taskHooks.useRestoreTaskMutation>
    )
    vi.mocked(taskHooks.useArchiveTaskMutation).mockReturnValue(
      idleMutation() as ReturnType<typeof taskHooks.useArchiveTaskMutation>
    )
    vi.mocked(taskHooks.useDeleteTaskMutation).mockReturnValue(
      idleMutation() as ReturnType<typeof taskHooks.useDeleteTaskMutation>
    )
    vi.mocked(taskHooks.useRescheduleThisAndFollowingMutation).mockReturnValue({
      mutateAsync: rescheduleThisAndFollowing,
      isPending: false,
    } as unknown as ReturnType<
      typeof taskHooks.useRescheduleThisAndFollowingMutation
    >)
    vi.mocked(roadmapHooks.useRoadmapV2).mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
    } as ReturnType<typeof roadmapHooks.useRoadmapV2>)
    vi.mocked(roadmapHooks.useGenerateRoadmapMutation).mockReturnValue({
      mutateAsync: generateRoadmap,
      isPending: false,
    } as unknown as ReturnType<typeof roadmapHooks.useGenerateRoadmapMutation>)
  })

  it('filters task definitions by lifecycle, independently of execution records and project totals', async () => {
    const user = userEvent.setup()
    const statuses = [
      'active',
      'draft',
      'paused',
      'completed',
      'cancelled',
      'archived',
    ] as const
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: statuses.map((status, index) => ({
        ...taskDefinition,
        id: 'task-' + (index + 1),
        title: '任务 ' + status,
        lifecycle_status: status,
      })),
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [openOccurrence, { ...openOccurrence, id: 'second' }],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    renderDetail('/projects/project-1?section=tasks&task_status=unknown')
    const list = () => within(screen.getByRole('list', { name: '项目任务' }))
    const filter = (name: string) => list().getByRole('button', { name })
    expect(filter('全部 6')).toHaveAttribute('aria-pressed', 'true')
    await user.click(filter('未完成 3'))
    expect(
      list()
        .getAllByRole('heading')
        .map((row) => row.textContent)
    ).toEqual(['任务 active', '任务 draft', '任务 paused'])
    const names = ['进行中', '草稿', '已暂停', '已完成', '已取消', '已归档']
    for (const [index, status] of statuses.entries()) {
      await user.click(filter(names[index] + ' 1'))
      expect(list().getByRole('heading')).toHaveTextContent('任务 ' + status)
    }
    expect(screen.getByLabelText('项目进度 2/8')).toBeVisible()
  })

  it('keeps matching task details and closes a record panel hidden by a filter', async () => {
    const user = userEvent.setup()
    renderDetail(
      '/projects/project-1?section=tasks&task_id=task-1&execution_records=1'
    )
    await user.click(screen.getByRole('button', { name: '进行中 1' }))
    expect(
      screen.getByRole('button', { name: '执行记录（1）' })
    ).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: '已完成 0' }))
    expect(
      screen.queryByRole('button', { name: '执行记录（1）' })
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '查看全部任务' })).toBeVisible()
  })

  it('creates a task in the current project and shows only the task lifecycle in the list', async () => {
    renderDetail()
    const user = userEvent.setup()

    const tasks = screen.getByRole('list', { name: '项目任务' })
    expect(
      within(tasks).getByLabelText(`${taskDefinition.title}任务状态`)
    ).toHaveTextContent('进行中')
    expect(screen.queryByText('定义：进行中')).not.toBeInTheDocument()
    expect(
      within(tasks).queryByLabelText('执行状态：未开始')
    ).not.toBeInTheDocument()
    expect(within(tasks).getByText('1 次执行')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '打开添加任务' }))
    await user.type(screen.getByLabelText('任务标题'), '完成领域评审')
    await user.click(screen.getByRole('button', { name: '添加任务' }))

    expect(screen.getByRole('tab', { name: '任务' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: 'project-1',
        title: '完成领域评审',
      })
    )
  })

  it('keeps execution progress collapsed until the task execution records are opened', async () => {
    renderDetail()
    const user = userEvent.setup()
    const tasks = screen.getByRole('list', { name: '项目任务' })
    await user.click(
      within(tasks).getByRole('heading', { name: taskDefinition.title })
    )
    expect(screen.queryByText('近期日程')).not.toBeInTheDocument()
    const records = screen.getByRole('button', { name: '执行记录（1）' })
    expect(records).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('执行状态：未开始')).not.toBeInTheDocument()
    await user.click(records)
    expect(records).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('本次执行')).toBeVisible()
    expect(screen.getByLabelText('执行状态：未开始')).toBeVisible()
    await user.click(records)
    expect(screen.queryByLabelText('执行状态：未开始')).not.toBeInTheDocument()
    await user.click(
      within(tasks).getByRole('button', {
        name: `查看${taskDefinition.title}的执行记录`,
      })
    )
    expect(records).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByLabelText('执行状态：未开始')).toBeVisible()
  })

  it('completes an unscheduled task using the task, schedule, and occurrence revisions', async () => {
    renderDetail('/projects/project-1?task_id=task-1')

    await userEvent.click(screen.getByRole('button', { name: '完成任务' }))

    expect(completeOccurrence).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-1',
      occurrenceID: 'occurrence-1',
      expectedRevisions: {
        expected_task_revision: 4,
        expected_schedule_revision: 2,
        expected_occurrence_revisions: { 'occurrence-1': 5 },
      },
    })
  })

  it('keeps task completion disabled while required items are unfinished', async () => {
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [
        {
          ...taskDefinition,
          completion_requirements: [
            { id: 'review', kind: 'check', title: '核对答案', completed: false },
          ],
        },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    renderDetail('/projects/project-1?task_id=task-1')

    const complete = screen.getByRole('button', { name: '完成任务' })
    expect(complete).toBeDisabled()
    expect(complete).toHaveAttribute('title', '还需完成 1 个必选项')
    await userEvent.click(complete)
    expect(completeOccurrence).not.toHaveBeenCalled()
  })

  it('completes only the selected execution of a recurring task', async () => {
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [
        { ...openOccurrence, recurring: true, planned_date: '2026-10-15' },
        {
          ...openOccurrence,
          id: 'occurrence-2',
          recurring: true,
          planned_date: '2026-10-16',
          task_revision: 3,
          revision: 7,
        },
        {
          ...openOccurrence,
          id: 'occurrence-3',
          recurring: true,
          planned_date: '2026-10-17',
          execution_status: 'done',
        },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    renderDetail('/projects/project-1?task_id=task-1')
    const user = userEvent.setup()

    expect(screen.queryByRole('button', { name: '完成任务' })).toBeNull()
    await user.click(screen.getByRole('button', { name: '执行记录（3）' }))
    expect(screen.getByRole('button', { name: '完成第 1 次执行' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '完成第 3 次执行' })).toBeNull()
    await user.click(screen.getByRole('button', { name: '完成第 2 次执行' }))

    expect(completeOccurrence).toHaveBeenCalledExactlyOnceWith({
      projectID: 'project-1',
      taskID: 'task-1',
      occurrenceID: 'occurrence-2',
      expectedRevisions: {
        expected_task_revision: 4,
        expected_schedule_revision: 2,
        expected_occurrence_revisions: { 'occurrence-2': 7 },
      },
    })
  })

  it('restores expanded execution records from a deep link', () => {
    renderDetail('/projects/project-1?task_id=task-1&execution_records=1')
    expect(
      screen.getByRole('button', { name: '执行记录（1）' })
    ).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByLabelText('执行状态：未开始')).toBeVisible()
  })

  it('uses the overview summary for progress and badges independently of visible tasks', () => {
    mockProjectSummary({ open_occurrence_count: 9 })
    renderDetail()

    const progress = screen.getByLabelText('项目进度 2/8')
    expect(progress).toHaveTextContent('已完成 2 / 8')
    expect(progress.querySelector('i')).toHaveStyle({ width: '25%' })
    expect(screen.getByRole('tab', { name: '日程 9' })).toBeVisible()
    expect(screen.getByRole('tab', { name: '任务' })).toBeVisible()
    expect(taskHooks.useProject).not.toHaveBeenCalled()
    expect(workspaceHooks.useProjectOverview).toHaveBeenCalledWith(
      'project-1',
      {
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        timezone: expect.any(String),
      }
    )
    expect(taskHooks.useTaskDefinitions).toHaveBeenCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
    expect(taskHooks.useOccurrences).toHaveBeenCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
    expect(taskHooks.useProjects).toHaveBeenCalledWith({}, { enabled: false })
  })

  it('shows indefinite progress without manufacturing a completion percentage', () => {
    mockProjectSummary({
      completion_percent: null,
      has_open_ended_recurrence: true,
    })
    renderDetail()

    const progress = screen.getByLabelText('项目进度 2/8，持续进行')
    expect(progress).toHaveTextContent('持续进行')
    expect(progress.querySelector('i')).toBeNull()
  })

  it('loads only the scoped lists needed by the selected content', async () => {
    renderDetail('/projects/project-1?section=roadmap')
    const user = userEvent.setup()

    expect(taskHooks.useTaskDefinitions).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: false }
    )
    expect(taskHooks.useOccurrences).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: false }
    )
    await user.click(screen.getByRole('tab', { name: '日程 1' }))
    expect(taskHooks.useTaskDefinitions).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: false }
    )
    expect(taskHooks.useOccurrences).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
  })

  it('checks server open count before completion even when no execution rows are loaded', async () => {
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: undefined,
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: undefined,
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    renderDetail('/projects/project-1?section=roadmap')
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '完成项目' }))
    const dialog = screen.getByRole('dialog', { name: '处理未完成执行实例' })
    expect(within(dialog).getByText('还有 1 个待执行实例')).toBeVisible()
    expect(
      within(dialog).getByRole('button', { name: '取消未完成实例并完成' })
    ).toBeDisabled()
    expect(completeProject).not.toHaveBeenCalled()
    expect(taskHooks.useTaskDefinitions).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
    expect(taskHooks.useOccurrences).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
  })

  it('can complete from a summary with no open occurrences without loading task content', async () => {
    mockProjectSummary({ open_occurrence_count: 0 })
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: undefined,
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: undefined,
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    renderDetail('/projects/project-1?section=roadmap')
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '完成项目' }))

    expect(completeProject).toHaveBeenCalledWith({
      projectID: project.id,
      expectedRevision: { expected_project_revision: project.revision },
    })
    expect(
      screen.queryByRole('dialog', { name: '处理未完成执行实例' })
    ).not.toBeInTheDocument()
    expect(taskHooks.useTaskDefinitions).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: false }
    )
    expect(taskHooks.useOccurrences).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: false }
    )
  })

  it('loads command data after the server rejects completion for draft execution instances', async () => {
    mockProjectSummary({ open_occurrence_count: 0 })
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [{ ...taskDefinition, lifecycle_status: 'draft' }],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    completeProject
      .mockRejectedValueOnce(
        new TaskDomainAPIError(
          409,
          'project_has_open_occurrences',
          'project has open occurrences',
          false
        )
      )
      .mockResolvedValueOnce({})
    renderDetail('/projects/project-1?section=roadmap')
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '完成项目' }))
    const dialog = await screen.findByRole('dialog', {
      name: '处理未完成执行实例',
    })
    expect(within(dialog).getByText('项目仍有未完成执行实例')).toBeVisible()
    expect(within(dialog).queryByText(/还有 0 个/)).not.toBeInTheDocument()
    expect(taskHooks.useTaskDefinitions).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
    expect(taskHooks.useOccurrences).toHaveBeenLastCalledWith(
      { project_id: 'project-1' },
      { enabled: true }
    )
    await user.click(
      within(dialog).getByRole('button', { name: '取消未完成实例并完成' })
    )

    expect(cancelTask).toHaveBeenCalledWith(
      expect.objectContaining({ taskID: 'task-1' })
    )
    await waitFor(() => expect(completeProject).toHaveBeenCalledTimes(2))
    expect(
      screen.queryByRole('dialog', { name: '处理未完成执行实例' })
    ).not.toBeInTheDocument()
  })

  it('shows an overview failure without deriving a fallback project from list queries', () => {
    vi.mocked(workspaceHooks.useProjectOverview).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    } as ReturnType<typeof workspaceHooks.useProjectOverview>)
    renderDetail()

    expect(screen.getByText('项目暂时不可用，请刷新后重试。')).toBeVisible()
    expect(taskHooks.useProject).not.toHaveBeenCalled()
    expect(taskHooks.useTaskDefinitions).toHaveBeenCalledWith(
      { project_id: 'project-1' },
      { enabled: false }
    )
  })

  it('creates a recurring task from the project page', async () => {
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '打开添加任务' }))
    await user.type(screen.getByLabelText('任务标题'), '每周复习词汇')
    await user.click(screen.getByText('安排与重复'))
    await user.selectOptions(
      screen.getByRole('combobox', { name: '新任务重复方式' }),
      'weekly'
    )
    await user.clear(screen.getByLabelText('新任务重复起始日期'))
    await user.type(screen.getByLabelText('新任务重复起始日期'), '2026-08-03')
    await user.click(screen.getByRole('button', { name: '添加任务' }))

    expect(createTask).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: 'project-1',
        title: '每周复习词汇',
        schedule: {
          recurrence_type: 'weekly',
          timing_type: 'date',
          timezone: expect.any(String),
          starts_on: '2026-08-03',
          rule: { interval: 1, weekdays: [1] },
        },
      })
    )
  })

  it('exposes Roadmap generation for learning projects without a route yet', () => {
    renderDetail()
    expect(
      screen.getAllByRole('button', { name: '生成学习 Roadmap' })[0]
    ).toBeVisible()
    expect(screen.getByRole('tab', { name: '学习路线' })).toBeVisible()
  })

  it('exposes completion requirements in a normal project task detail', async () => {
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByText('复习 N2 语法'))

    expect(screen.getByText('完成门槛')).toBeVisible()
    expect(screen.getByText('0 / 0')).toBeVisible()
    expect(screen.getByRole('button', { name: '添加必选项' })).toBeEnabled()
  })

  it('starts a planning project through the lifecycle command', async () => {
    vi.mocked(workspaceHooks.useProjectOverview).mockReturnValue({
      data: { project: { ...project, status: 'planning' } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof workspaceHooks.useProjectOverview>)
    activateProject.mockResolvedValue({
      project_id: project.id,
      project_revision: project.revision + 1,
      status: 'active',
    })
    renderDetail()
    const user = userEvent.setup()

    expect(
      screen.queryByRole('button', { name: '完成项目' })
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '开始项目' }))

    await waitFor(() =>
      expect(activateProject).toHaveBeenCalledWith({
        projectID: project.id,
        expectedRevision: {
          expected_project_revision: project.revision,
        },
      })
    )
  })

  it('shows a visible error when publishing a stale task definition', async () => {
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [{ ...taskDefinition, lifecycle_status: 'draft' }],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    publishTask.mockRejectedValue(
      new TaskDomainRevisionConflictError(
        'the resource changed',
        {
          expected_task_revision: 4,
          expected_schedule_revision: 2,
          expected_occurrence_revisions: {},
        },
        { task_revision: 5 }
      )
    )
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByText('复习 N2 语法'))
    await user.click(screen.getByRole('button', { name: '发布' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '任务已在其他窗口更新，请刷新后重试。'
    )
  })

  it('submits optional generation guidance from the project page', async () => {
    generateRoadmap.mockResolvedValue({
      id: 'roadmap-1',
      project_id: 'project-1',
      title: '日语学习路线',
      description: '',
      status: 'active',
      revision: 1,
      nodes: [],
      edges: [],
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(
      screen.getAllByRole('button', { name: '生成学习 Roadmap' })[0]
    )
    const dialog = screen.getByRole('dialog', {
      name: '生成学习 Roadmap',
    })
    await user.type(
      within(dialog).getByRole('textbox', { name: '补充生成要求' }),
      '优先口语实战'
    )
    await user.click(
      within(dialog).getByRole('button', {
        name: '生成学习 Roadmap',
      })
    )

    await waitFor(() =>
      expect(generateRoadmap).toHaveBeenCalledWith({
        prompt: '优先口语实战',
      })
    )
  })

  it('keeps generation guidance and explains an AI timeout in Chinese', async () => {
    generateRoadmap.mockRejectedValue(
      new Error(
        'custom roadmap prompt could not be applied: decode AI response: context deadline exceeded'
      )
    )
    renderDetail()
    const user = userEvent.setup()

    await user.click(
      screen.getAllByRole('button', { name: '生成学习 Roadmap' })[0]
    )
    const dialog = screen.getByRole('dialog', {
      name: '生成学习 Roadmap',
    })
    const guidance = within(dialog).getByRole('textbox', {
      name: '补充生成要求',
    })
    await user.type(guidance, '优先覆盖训练 Infra')
    await user.click(
      within(dialog).getByRole('button', {
        name: '生成学习 Roadmap',
      })
    )

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'AI 生成超时。补充要求已保留，请稍后重试；若仍超时，可适当精简要求。'
    )
    expect(guidance).toHaveValue('优先覆盖训练 Infra')
  })

  it('opens each project action from the overflow menu', async () => {
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '项目操作' }))
    const menu = screen.getByRole('menu', { name: '项目操作菜单' })
    expect(
      within(menu).getByRole('menuitem', { name: /编辑项目信息/ })
    ).toBeVisible()
    expect(
      within(menu).getByRole('menuitem', { name: /归档项目/ })
    ).toBeVisible()
    expect(
      within(menu).getByRole('menuitem', { name: /删除项目/ })
    ).toBeVisible()

    await user.click(
      within(menu).getByRole('menuitem', { name: /编辑项目信息/ })
    )
    expect(screen.getByRole('dialog', { name: '编辑项目信息' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: '项目名称' })).toHaveValue(
      '日语学习'
    )
    await user.click(screen.getByRole('button', { name: '取消' }))

    await user.click(screen.getByRole('button', { name: '项目操作' }))
    await user.click(screen.getByRole('menuitem', { name: /归档项目/ }))
    expect(screen.getByRole('dialog', { name: '归档项目' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '取消' }))

    await user.click(screen.getByRole('button', { name: '项目操作' }))
    await user.click(screen.getByRole('menuitem', { name: /删除项目/ }))
    expect(screen.getByRole('dialog', { name: '删除项目' })).toBeVisible()
  })

  it('updates project settings through the overflow menu', async () => {
    updateProject.mockResolvedValue({
      ...project,
      name: '日语冲刺',
      horizon: 'short',
      revision: 4,
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '项目操作' }))
    await user.click(screen.getByRole('menuitem', { name: /编辑项目信息/ }))
    const nameInput = screen.getByRole('textbox', { name: '项目名称' })
    await user.clear(nameInput)
    await user.type(nameInput, '日语冲刺')
    await user.selectOptions(
      screen.getByRole('combobox', { name: '项目周期' }),
      'short'
    )
    await user.click(screen.getByRole('button', { name: '保存修改' }))

    await waitFor(() =>
      expect(updateProject).toHaveBeenCalledWith({
        projectID: 'project-1',
        input: {
          name: '日语冲刺',
          horizon: 'short',
          expected_project_revision: 3,
        },
      })
    )
  })

  it('requires an explicit cancel-or-move decision before completing a project with open occurrences', async () => {
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '完成项目' }))

    expect(
      screen.getByRole('dialog', { name: '处理未完成执行实例' })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: '取消未完成实例并完成' })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: '迁移到其他项目' })).toBeVisible()
    expect(completeProject).not.toHaveBeenCalled()
  })

  it('cancels non-terminal task aggregates before completing the project', async () => {
    cancelTask.mockResolvedValue({
      task_revision: 5,
      schedule_revision: 2,
      occurrence_revisions: { 'occurrence-1': 6 },
    })
    completeProject.mockResolvedValue({
      project_id: 'project-1',
      project_revision: 4,
      status: 'completed',
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '完成项目' }))
    await user.click(
      screen.getByRole('button', { name: '取消未完成实例并完成' })
    )

    await waitFor(() => expect(cancelTask).toHaveBeenCalled())
    expect(cancelTask).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-1',
      expectedRevisions: {
        expected_task_revision: 4,
        expected_schedule_revision: 2,
        expected_occurrence_revisions: { 'occurrence-1': 5 },
      },
    })
    expect(completeProject).toHaveBeenCalledWith({
      projectID: 'project-1',
      expectedRevision: { expected_project_revision: 3 },
    })
  })

  it('moves task definitions to the selected project before completing', async () => {
    updateTask.mockResolvedValue({
      ...taskDefinition,
      project_id: 'project-2',
      revision: 5,
    })
    completeProject.mockResolvedValue({
      project_id: 'project-1',
      project_revision: 4,
      status: 'completed',
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '完成项目' }))
    await user.click(screen.getByRole('button', { name: '迁移到其他项目' }))
    await user.selectOptions(screen.getByLabelText('目标项目'), 'project-2')
    await user.click(screen.getByRole('button', { name: '迁移任务并完成' }))

    await waitFor(() => expect(updateTask).toHaveBeenCalled())
    expect(updateTask).toHaveBeenCalledWith({
      projectID: 'project-1',
      taskID: 'task-1',
      input: {
        project_id: 'project-2',
        expected_task_revision: 4,
        expected_schedule_revision: 2,
      },
    })
    expect(completeProject).toHaveBeenCalled()
  })

  it('cancels actionable and draft task instances before completing and keeps the whole operation busy', async () => {
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [
        taskDefinition,
        {
          ...taskDefinition,
          id: 'task-2',
          title: '第二项草稿',
          lifecycle_status: 'draft',
        },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [
        openOccurrence,
        { ...openOccurrence, id: 'occurrence-2', task_id: 'task-2' },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    let finishFirst!: () => void
    cancelTask.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishFirst = resolve
        })
    )
    cancelTask.mockResolvedValueOnce({})
    completeProject.mockResolvedValueOnce({})
    renderDetail()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '完成项目' }))
    const dialog = screen.getByRole('dialog', { name: '处理未完成执行实例' })
    await user.click(
      within(dialog).getByRole('button', { name: '取消未完成实例并完成' })
    )
    expect(
      within(dialog).getByRole('button', { name: '正在完成…' })
    ).toBeDisabled()
    expect(
      within(dialog).getByRole('button', { name: '迁移到其他项目' })
    ).toBeDisabled()
    expect(completeProject).not.toHaveBeenCalled()
    finishFirst()
    await waitFor(() => expect(completeProject).toHaveBeenCalledTimes(1))
    expect(
      cancelTask.mock.calls.map(([variables]) => variables.taskID)
    ).toEqual(['task-1', 'task-2'])
    expect(cancelTask.mock.invocationCallOrder[1]).toBeLessThan(
      completeProject.mock.invocationCallOrder[0]
    )
    expect(
      screen.queryByRole('dialog', { name: '处理未完成执行实例' })
    ).not.toBeInTheDocument()
  })

  it('shows cancellation failure inside the decision dialog and does not complete the project', async () => {
    cancelTask.mockRejectedValueOnce(new Error('request failed'))
    renderDetail()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '完成项目' }))
    const dialog = screen.getByRole('dialog', { name: '处理未完成执行实例' })
    await user.click(
      within(dialog).getByRole('button', { name: '取消未完成实例并完成' })
    )
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '取消任务后完成项目失败'
    )
    expect(completeProject).not.toHaveBeenCalled()
    expect(
      within(dialog).getByRole('button', { name: '取消未完成实例并完成' })
    ).toBeEnabled()
  })

  it('handles direct project completion failure when there are no open occurrences', async () => {
    mockProjectSummary({ open_occurrence_count: 0 })
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof taskHooks.useOccurrences>)
    completeProject.mockRejectedValueOnce(new Error('request failed'))
    renderDetail()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '完成项目' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '完成项目失败，请刷新项目后重试。'
    )
    expect(screen.getByRole('button', { name: '完成项目' })).toBeEnabled()
  })

  it('edits the task name, description, and attachment links', async () => {
    updateTask.mockResolvedValue({
      ...taskDefinition,
      title: '复习 N2 核心语法',
      description: '完成错题整理',
      attachment_links: [{ name: '复习资料', url: 'https://example.com/n2' }],
      revision: 5,
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByText('复习 N2 语法'))
    await user.click(screen.getByRole('button', { name: '编辑任务' }))

    const title = screen.getByRole('textbox', { name: '任务名' })
    await user.clear(title)
    await user.type(title, '复习 N2 核心语法')
    await user.type(
      screen.getByRole('textbox', { name: '任务描述' }),
      '完成错题整理'
    )
    await user.click(screen.getByRole('button', { name: '添加附件链接' }))
    await user.type(
      screen.getByRole('textbox', { name: '附件 1 名称' }),
      '复习资料'
    )
    await user.type(
      screen.getByRole('textbox', { name: '附件 1 链接' }),
      'https://example.com/n2'
    )
    await user.click(screen.getByRole('button', { name: '保存任务' }))

    await waitFor(() =>
      expect(updateTask).toHaveBeenCalledWith({
        projectID: 'project-1',
        taskID: 'task-1',
        input: {
          title: '复习 N2 核心语法',
          description: '完成错题整理',
          attachment_links: [
            { name: '复习资料', url: 'https://example.com/n2' },
          ],
          expected_task_revision: 4,
          expected_schedule_revision: 2,
        },
      })
    )
  })

  it('turns a one-time task into a weekly recurring schedule from the inspector', async () => {
    rescheduleThisAndFollowing.mockResolvedValue({
      task_revision: 4,
      schedule_revision: 3,
      schedule_version: 3,
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByText('复习 N2 语法'))
    await user.click(screen.getByRole('button', { name: '设置重复' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: '重复频率' }),
      'weekly'
    )
    const startsOn = screen.getByLabelText('重复开始日期')
    await user.clear(startsOn)
    await user.type(startsOn, '2026-08-03')

    expect(screen.getByText('从开始日期起，每周一重复。')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '保存安排' }))

    await waitFor(() =>
      expect(rescheduleThisAndFollowing).toHaveBeenCalledWith({
        projectID: 'project-1',
        taskID: 'task-1',
        input: {
          expected_task_revision: 4,
          expected_schedule_revision: 2,
          effective_from: '2026-08-03',
          generate_through_exclusive: '2026-11-02',
          schedule: {
            recurrence_type: 'weekly',
            timing_type: 'date',
            timezone: expect.any(String),
            starts_on: '2026-08-03',
            rule: { interval: 1, weekdays: [1] },
          },
        },
      })
    )
  })

  it('saves the workday preset without leaking UI-only weekdays into the schedule body', async () => {
    rescheduleThisAndFollowing.mockResolvedValue({
      task_revision: 4,
      schedule_revision: 3,
      schedule_version: 3,
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByText('复习 N2 语法'))
    await user.click(screen.getByRole('button', { name: '设置重复' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: '重复频率' }),
      'weekdays'
    )
    const startsOn = screen.getByLabelText('重复开始日期')
    await user.clear(startsOn)
    await user.type(startsOn, '2026-10-13')
    await user.click(screen.getByRole('button', { name: '保存安排' }))

    await waitFor(() =>
      expect(rescheduleThisAndFollowing).toHaveBeenCalledWith({
        projectID: 'project-1',
        taskID: 'task-1',
        input: {
          expected_task_revision: 4,
          expected_schedule_revision: 2,
          effective_from: '2026-10-13',
          generate_through_exclusive: '2027-01-12',
          schedule: {
            recurrence_type: 'weekly',
            timing_type: 'date',
            timezone: expect.any(String),
            starts_on: '2026-10-13',
            rule: { interval: 1, weekdays: [1, 2, 3, 4, 5] },
          },
        },
      })
    )
  })

  it('starts a replacement schedule after later completed occurrences', async () => {
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [
        {
          ...openOccurrence,
          id: 'overdue-open',
          occurrence_key: '2026-10-14',
          planned_date: '2026-10-14',
        },
        {
          ...openOccurrence,
          id: 'completed-15',
          occurrence_key: '2026-10-15',
          planned_date: '2026-10-15',
          execution_status: 'done',
          completed_at: '2026-10-15T03:00:00Z',
        },
        {
          ...openOccurrence,
          id: 'completed-16',
          occurrence_key: '2026-10-16',
          planned_date: '2026-10-16',
          execution_status: 'done',
          completed_at: '2026-10-16T03:00:00Z',
        },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    rescheduleThisAndFollowing.mockResolvedValue({
      task_revision: 4,
      schedule_revision: 3,
      schedule_version: 3,
    })
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByText('复习 N2 语法'))
    await user.click(screen.getByRole('button', { name: '设置重复' }))
    await user.selectOptions(
      screen.getByRole('combobox', { name: '重复频率' }),
      'weekdays'
    )
    await user.click(screen.getByRole('button', { name: '保存安排' }))

    await waitFor(() =>
      expect(rescheduleThisAndFollowing).toHaveBeenCalledWith(
        expect.objectContaining({
          input: expect.objectContaining({
            effective_from: '2026-10-17',
            generate_through_exclusive: '2027-01-16',
            schedule: expect.objectContaining({
              starts_on: '2026-10-14',
              rule: { interval: 1, weekdays: [1, 2, 3, 4, 5] },
            }),
          }),
        })
      )
    )
  })

  it('shows and restores the current recurring schedule metadata', async () => {
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [
        {
          ...openOccurrence,
          occurrence_key: '2026-08-03',
          planned_date: '2026-08-03',
          planned_start_at: '2026-08-03T03:00:00Z',
          planned_end_at: '2026-08-03T03:30:00Z',
          recurrence_type: 'weekly',
          recurring: true,
          timing_type: 'time_block',
          timezone: 'Asia/Shanghai',
        },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    renderDetail()
    const user = userEvent.setup()

    await user.click(screen.getByText('复习 N2 语法'))

    expect(screen.getByText('每周 · 固定时间')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '设置重复' }))

    expect(screen.getByRole('combobox', { name: '重复频率' })).toHaveValue(
      'weekly'
    )
    expect(screen.getByRole('combobox', { name: '重复安排方式' })).toHaveValue(
      'time_block'
    )
    expect(screen.getByLabelText('重复开始日期')).toHaveValue('2026-08-03')
    expect(screen.getByLabelText('重复开始时间')).toHaveValue('11:00')
    expect(screen.getByLabelText('重复时长（分钟）')).toHaveValue(30)
  })

  it('orders today’s project occurrences and applies the precise revision and completion gate', async () => {
    const date = createWorkspaceQueryParams().date
    const complete = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({})
    vi.mocked(taskHooks.useCompleteOccurrenceMutation).mockReturnValue({
      mutateAsync: complete,
    } as unknown as ReturnType<typeof taskHooks.useCompleteOccurrenceMutation>)
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [
        taskDefinition,
        {
          ...taskDefinition,
          id: 'locked',
          completion_requirements: [
            { id: 'gate', kind: 'check', title: '完成阅读', completed: false },
          ],
        },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    const item = {
      ...openOccurrence,
      recurring: true,
      planned_date: date,
      task_revision: 7,
      schedule_revision: 4,
    }
    vi.mocked(taskHooks.useOccurrences).mockReturnValue({
      data: [
        {
          ...item,
          id: 'late',
          planned_start_at: date + 'T19:30:00',
          title: '晚间练习',
        },
        { ...item, id: 'gone', execution_status: 'done', title: '已完成' },
        {
          ...item,
          id: 'future',
          planned_date: '2099-12-20',
          title: '别的日期',
        },
        {
          ...item,
          id: 'early',
          planned_start_at: date + 'T09:30:00',
          title: '早读',
        },
        { ...item, id: 'locked', task_id: 'locked', title: '必读' },
      ],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useOccurrences>)
    renderDetail()
    const today = within(screen.getByRole('region', { name: '今天的任务' }))
    const rows = today.getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('必读')
    expect(today.getByRole('button', { name: '完成必读' })).toBeDisabled()
    expect(rows[1]).toHaveTextContent('早读09:30')
    expect(rows[2]).toHaveTextContent('晚间练习19:30')
    const user = userEvent.setup()
    const button = today.getByRole('button', { name: '完成早读' })
    await user.click(button)
    expect(await today.findByRole('alert')).toHaveTextContent('完成失败')
    await user.click(button)
    expect(complete).toHaveBeenLastCalledWith({
      taskID: 'task-1',
      projectID: 'project-1',
      occurrenceID: 'early',
      expectedRevisions: {
        expected_task_revision: 7,
        expected_schedule_revision: 4,
        expected_occurrence_revisions: { early: 5 },
      },
    })
    expect(today.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('limits overview note requests to two unique IDs and opens the complete linked list', async () => {
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: ['one', 'one', 'two', 'three'].map((task_note_id, i) => ({
        ...taskDefinition,
        id: 'task-' + i,
        task_note_id,
      })),
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(notesApi.getNote).mockImplementation(async (id) => ({
      id,
      title: '笔记 ' + id,
      body: '**要点** ' + id,
      folder_id: '',
      tags: '[]',
      projects: [],
      created_at: 1,
      updated_at: 2,
    }))
    renderDetail()
    expect(await screen.findByText('要点 two')).toBeVisible()
    expect(notesApi.getNote).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('笔记 three')).not.toBeInTheDocument()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /查看全部 3/ }))
    expect(
      await screen.findByRole('link', { name: /笔记 three/ })
    ).toHaveAttribute('href', '/editor/three')
  })

  it('lists notes linked through tasks in the project notes section', async () => {
    vi.mocked(taskHooks.useTaskDefinitions).mockReturnValue({
      data: [{ ...taskDefinition, task_note_id: 'note-1' }],
      isLoading: false,
    } as ReturnType<typeof taskHooks.useTaskDefinitions>)
    vi.mocked(notesApi.getNote).mockResolvedValue({
      id: 'note-1',
      title: 'N2 复习记录',
      body: '',
      folder_id: '__uncategorized',
      tags: '[]',
      projects: [],
      created_at: 1,
      updated_at: 2,
    })
    renderDetail()
    const user = userEvent.setup()

    expect(await screen.findByText('N2 复习记录')).toBeVisible()
    expect(notesApi.getNote).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('tab', { name: '笔记' }))

    expect(await screen.findByText('N2 复习记录')).toBeVisible()
    expect(screen.getByRole('link', { name: /N2 复习记录/ })).toHaveAttribute(
      'href',
      '/editor/note-1'
    )
  })
})

function renderDetail(path = '/projects/project-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/projects/:projectID" element={<ProjectDetail />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  )
}

function idleMutation() {
  return { mutateAsync: vi.fn(), isPending: false } as unknown
}

const project: ProjectWithSummary = {
  id: 'project-1',
  name: '日语学习',
  kind: 'learning',
  horizon: 'long',
  status: 'active',
  revision: 3,
  summary: {
    completed_task_count: 2,
    total_actionable_task_count: 8,
    open_occurrence_count: 1,
    blocked_occurrence_count: 0,
    has_open_ended_recurrence: false,
    next_occurrence: null,
    completion_percent: 25,
  },
}

const taskDefinition: import('../api/taskDomain').TaskV2 = {
  id: 'task-1',
  project_id: 'project-1',
  title: '复习 N2 语法',
  priority: 1,
  sort_order: 0,
  lifecycle_status: 'active',
  revision: 4,
  schedule_revision: 2,
}

const openOccurrence: import('../api/taskDomain').OccurrenceV2 = {
  id: 'occurrence-1',
  task_id: 'task-1',
  occurrence_key: 'once',
  execution_status: 'open',
  revision: 5,
  generated_schedule_revision: 2,
}

function mockProjectSummary(summary: Partial<ProjectSummary>) {
  vi.mocked(workspaceHooks.useProjectOverview).mockReturnValue({
    data: {
      project: { ...project, summary: { ...project.summary, ...summary } },
    },
    isLoading: false,
    isError: false,
  } as unknown as ReturnType<typeof workspaceHooks.useProjectOverview>)
}
