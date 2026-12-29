import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from './ui/button'
import { Modal } from './ui/Modal'

import {
  getQuickCaptureCapabilities,
  parseQuickCaptureWithAI,
  type QuickCaptureAISchedulePatch,
  type QuickCaptureCapabilities,
} from '../api/quickCapture'
import {
  type ProjectV2,
  TaskDomainRevisionConflictError,
} from '../api/taskDomain'
import { useCreateTaskMutation, useProjects } from '../hooks/useTaskDomain'
import { useUIStore } from '../stores/ui'
import {
  parseQuickCaptureText,
  type QuickCaptureParseResult,
  type QuickCaptureSchedulePatch,
} from '../utils/quickCaptureParsing'
import {
  buildTaskScheduleInput,
  createTaskScheduleDraft,
  type TaskScheduleDraft,
  TaskScheduleFields,
  taskScheduleValidationError,
} from './taskDomain/TaskScheduleFields'

export function QuickCaptureV2() {
  const setCaptureOpen = useUIStore((state) => state.setCaptureOpen)
  const openPlanCapture = useUIStore((state) => state.openPlanCapture)
  const showNotice = useUIStore((state) => state.showNotice)
  const projectsQuery = useProjects()
  const createTask = useCreateTaskMutation()
  const [title, setTitle] = useState('')
  const submitting = useRef(false)
  const [selectedProjectID, setSelectedProjectID] = useState('')
  const [schedule, setSchedule] = useState(createTaskScheduleDraft)
  const [error, setError] = useState('')
  const [capabilities, setCapabilities] =
    useState<QuickCaptureCapabilities | null>(null)
  const [aiParsing, setAiParsing] = useState(false)
  const [aiPriority, setAiPriority] = useState<number | null>(null)
  const [aiError, setAiError] = useState('')
  const availableProjects = useMemo(
    () =>
      (projectsQuery.data ?? []).filter(
        (project) => project.status !== 'completed' && project.status !== 'archived'
      ),
    [projectsQuery.data]
  )
  const parseResult = useMemo(
    () => parseQuickCaptureText(title, { projects: availableProjects }),
    [title, availableProjects]
  )
  const appliedParseKey = useRef('')
  useEffect(() => {
    const key = parseSignatureKey(parseResult)
    if (appliedParseKey.current === key) return
    appliedParseKey.current = key
    if (parseResult.projectID) setSelectedProjectID(parseResult.projectID)
    const patch = parseResult.schedule
    if (!patch) return
    setSchedule((current) => mergeParsedSchedule(current, patch))
  }, [parseResult])
  useEffect(() => {
    let cancelled = false
    getQuickCaptureCapabilities()
      .then((value) => {
        if (!cancelled) setCapabilities(value)
      })
      .catch(() => {
        if (!cancelled) setCapabilities(null)
      })
    return () => {
      cancelled = true
    }
  }, [])
  const inbox = availableProjects.find(
    (project) => project.system_role === 'inbox'
  )
  const selectedProject =
    availableProjects.find((project) => project.id === selectedProjectID) ??
    inbox ??
    availableProjects[0]

  async function handleAiParse() {
    const text = title.trim()
    if (text === '' || aiParsing) return
    setAiParsing(true)
    setAiError('')
    try {
      const result = await parseQuickCaptureWithAI(
        text,
        availableProjects.map((project) => project.name)
      )
      setTitle(result.title.trim() !== '' ? result.title.trim() : text)
      setAiPriority(result.priority)
      if (result.project) {
        const match = availableProjects.find(
          (project) => project.name === result.project
        )
        if (match) setSelectedProjectID(match.id)
      }
      if (result.schedule) {
        const patch = aiScheduleToPatch(result.schedule)
        setSchedule((current) => mergeParsedSchedule(current, patch))
      }
    } catch {
      setAiError('AI 解析失败，已保留原始内容，可直接创建任务。')
    } finally {
      setAiParsing(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedProject || title.trim() === '' || submitting.current) return
    const scheduleError = taskScheduleValidationError(schedule)
    if (scheduleError !== '') {
      setError(scheduleError)
      return
    }
    setError('')
    submitting.current = true
    try {
      await createTask.mutateAsync({
        project_id: selectedProject.id,
        title: parseResult.title,
        priority: aiPriority ?? parseResult.priority ?? 0,
        schedule: buildTaskScheduleInput(schedule),
      })
      showNotice(`任务已添加到「${selectedProject.name}」`)
      setCaptureOpen(false)
    } catch (caught) {
      setError(
        caught instanceof TaskDomainRevisionConflictError
          ? '收件箱已更新，你的输入仍在。请刷新后重试。'
          : '创建失败，请稍后重试。'
      )
    } finally {
      submitting.current = false
    }
  }

  return (
    <Modal
      className="capture-dialog"
      labelledBy="quick-capture-v2-title"
      onClose={() => {
        if (!submitting.current) setCaptureOpen(false)
      }}
    >
      <form
        className="quick-capture-modal quick-capture-v2"
        onSubmit={handleSubmit}
        onKeyDown={(event) => {
          if (
            (event.metaKey || event.ctrlKey) &&
            event.key === 'Enter' &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault()
            event.currentTarget.requestSubmit()
          }
        }}
      >
        <header className="quick-capture-heading">
          <div>
            <h2 id="quick-capture-v2-title">快速捕获任务</h2>
            <p>先记下来，再从容安排。默认存入收件箱，也可以选择项目和日期。</p>
          </div>
          <button
            type="button"
            className="quick-capture-close"
            aria-label="关闭快速捕获"
            disabled={createTask.isPending}
            onClick={() => setCaptureOpen(false)}
          >
            ×
          </button>
        </header>
        <Button
          type="button"
          variant="outline"
          onClick={() => openPlanCapture(selectedProject?.id)}
        >
          语音 / 文字生成计划
        </Button>
        {capabilities?.available ? (
          <Button
            type="button"
            variant="outline"
            disabled={aiParsing || title.trim() === ''}
            onClick={handleAiParse}
          >
            {aiParsing ? 'AI 解析中…' : 'AI 智能解析'}
          </Button>
        ) : null}
        <textarea
          aria-label="快速捕获任务标题"
          className="quick-capture-textarea"
          value={title}
          rows={3}
          placeholder="有什么需要记下来？"
          autoFocus
          data-modal-autofocus
          onChange={(event) => {
            setTitle(event.target.value)
            setAiPriority(null)
          }}
        />
        {parseHintFor(parseResult) !== '' ? (
          <p className="quick-capture-parse-hint" role="status">
            {parseHintFor(parseResult)}
          </p>
        ) : null}
        {capabilities && !capabilities.available && capabilities.reason ? (
          <p className="quick-capture-parse-hint" role="status">
            {capabilities.reason}
          </p>
        ) : null}
        <div className="quick-capture-v2-destination">
          <label>
            <span>归属项目</span>
            <select
              aria-label="归属项目"
              value={selectedProject?.id ?? ''}
              disabled={
                projectsQuery.isLoading || availableProjects.length === 0
              }
              onChange={(event) => setSelectedProjectID(event.target.value)}
            >
              {availableProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {projectOptionLabel(project)}
                </option>
              ))}
            </select>
          </label>
          <small>
            默认进入系统收件箱；也可以直接归入正在规划或推进的项目。
          </small>
        </div>
        <TaskScheduleFields
          className="quick-capture-v2-schedule"
          value={schedule}
          onChange={setSchedule}
        />
        {projectsQuery.isError ? (
          <div className="quick-capture-error" role="alert">
            无法读取项目，请稍后重新打开。
          </div>
        ) : null}
        {!projectsQuery.isLoading &&
        !projectsQuery.isError &&
        availableProjects.length === 0 ? (
          <div className="quick-capture-error" role="alert">
            暂无可用项目，请先创建项目。
          </div>
        ) : null}
        {aiError !== '' ? (
          <div className="quick-capture-error" role="alert">
            {aiError}
          </div>
        ) : null}
        {error !== '' ? (
          <div className="quick-capture-error" role="alert">
            {error}
          </div>
        ) : null}
        <div className="quick-capture-actions">
          <button
            type="button"
            className="secondary-action"
            disabled={createTask.isPending}
            onClick={() => setCaptureOpen(false)}
          >
            取消
          </button>
          <button
            type="submit"
            className="primary-action"
            disabled={
              !selectedProject || title.trim() === '' || createTask.isPending
            }
          >
            {createTask.isPending ? '正在创建…' : '创建任务'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function projectOptionLabel(project: ProjectV2) {
  if (project.system_role === 'inbox') return `${project.name} · 系统收件箱`
  if (project.system_role === 'personal')
    return `${project.name} · 系统个人项目`
  return `${project.name} · ${project.kind === 'learning' ? '学习项目' : '标准项目'}`
}

function parseSignatureKey(result: QuickCaptureParseResult): string {
  return JSON.stringify([
    result.projectID,
    result.priority,
    result.schedule,
    result.ambiguous,
  ])
}

function mergeParsedSchedule(
  current: TaskScheduleDraft,
  patch: QuickCaptureSchedulePatch
): TaskScheduleDraft {
  let next = current
  if (patch.recurrenceType !== 'none') {
    next = {
      ...next,
      recurrenceType: patch.recurrenceType,
      weeklyDays: patch.weeklyDays,
      interval: patch.interval,
    }
  }
  if (patch.startsOn) next = { ...next, startsOn: patch.startsOn }
  if (patch.startTime) {
    next = {
      ...next,
      startTime: patch.startTime,
      endTime: patch.endTime || patch.startTime,
    }
  }
  if (
    patch.timingType === 'time_block' ||
    (patch.timingType && next.timingType === 'unscheduled')
  ) {
    next = { ...next, timingType: patch.timingType }
  }
  return next
}

function aiScheduleToPatch(
  patch: QuickCaptureAISchedulePatch
): QuickCaptureSchedulePatch {
  const recurrence = ['none', 'daily', 'weekly', 'monthly'].includes(
    patch.recurrence_type
  )
    ? (patch.recurrence_type as QuickCaptureSchedulePatch['recurrenceType'])
    : 'none'
  const timingType =
    patch.timing_type === 'date' || patch.timing_type === 'time_block'
      ? patch.timing_type
      : undefined
  return {
    recurrenceType: recurrence,
    weeklyDays: patch.weekly_days,
    interval: patch.interval,
    timingType,
    startsOn: patch.starts_on,
    startTime: patch.start_time,
    endTime: patch.end_time,
  }
}

function parseHintFor(result: QuickCaptureParseResult): string {
  if (result.ambiguous) {
    return '时间或重复规则存在歧义，请在下方排期中确认。'
  }
  const patch = result.schedule
  if (!patch) return ''
  const parts: string[] = []
  if (patch.startsOn) parts.push(`日期 ${patch.startsOn}`)
  if (patch.startTime) {
    parts.push(
      patch.endTime && patch.endTime !== patch.startTime
        ? `时间 ${patch.startTime}–${patch.endTime}`
        : `时间 ${patch.startTime}`
    )
  }
  const recurrence = recurrenceHintFor(patch)
  if (recurrence !== '') parts.push(recurrence)
  return parts.length > 0 ? `已识别：${parts.join('，')}` : ''
}

function recurrenceHintFor(patch: QuickCaptureSchedulePatch): string {
  const interval = patch.interval !== undefined && patch.interval > 1 ? patch.interval : 1
  switch (patch.recurrenceType) {
    case 'daily':
      return interval > 1 ? `每 ${interval} 天重复` : '每天重复'
    case 'weekly': {
      const days = patch.weeklyDays ?? []
      const suffix =
        days.length > 0 ? `（${days.map(weekdayLabel).join('、')}）` : ''
      return interval > 1
        ? `每 ${interval} 周重复${suffix}`
        : `每周重复${suffix}`
    }
    case 'monthly':
      return interval > 1 ? `每 ${interval} 个月重复` : '每月重复'
    default:
      return ''
  }
}

function weekdayLabel(weekday: number): string {
  const labels = ['日', '一', '二', '三', '四', '五', '六']
  return `周${labels[weekday] ?? weekday}`
}
