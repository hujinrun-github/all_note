import {
  ArrowRight,
  Check,
  FolderInput,
  Flag,
  ListChecks,
  Plus,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { OccurrenceV2, ProjectV2, TaskV2 } from '../../api/taskDomain'
import { Button } from '../ui/button'
import { NativeSelect } from '../ui/native-select'
import {
  TaskLifecycleStatusLabel,
  formatOccurrenceSchedule,
  taskLifecycleLabel,
} from './TaskDomainWorkspace'
import {
  batchLabels,
  type BatchAction,
  type BatchKind,
  type BatchItem,
} from './projectTaskBatch'
import {
  ProjectTaskBatchDialog,
  type BatchResult,
} from './ProjectTaskBatchDialog'
import {
  isUnfinishedTask,
  matchesProjectTaskFilter,
  projectTaskCounts,
  projectTaskFilters,
  type ProjectTaskFilter,
} from './projectTaskStatus'
import '../../styles/project-task-batch.css'

function filterLabel(filter: ProjectTaskFilter) {
  if (filter === 'all') return '全部'
  if (filter === 'unfinished') return '未完成'
  return taskLifecycleLabel(filter)
}

interface ProjectTaskListProps {
  project: ProjectV2
  tasks: TaskV2[]
  filter: ProjectTaskFilter
  onFilterChange: (filter: ProjectTaskFilter) => void
  occurrencesByTask: Map<string, OccurrenceV2[]>
  selectedTaskID: string
  disabled: boolean
  onSelect: (taskID: string | null, records?: boolean) => void
  onCreate: () => void
}

const moreActions: BatchKind[] = [
  'publish',
  'pause',
  'resume',
  'cancel',
  'restore',
  'archive',
  'delete',
]

export function ProjectTaskList({
  project,
  tasks: projectTasks,
  filter,
  onFilterChange,
  occurrencesByTask,
  selectedTaskID,
  disabled,
  onSelect,
  onCreate,
}: ProjectTaskListProps) {
  const [selection, setSelection] = useState<Set<string> | null>(null)
  const [review, setReview] = useState<{
    items: BatchItem[]
    action: BatchAction
  } | null>(null)
  const [result, setResult] = useState<BatchResult | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const resultPanel = useRef<HTMLDivElement>(null)
  const counts = projectTaskCounts(projectTasks)
  const tasks =
    filter === 'all'
      ? projectTasks
      : projectTasks.filter((task) => matchesProjectTaskFilter(task, filter))
  const picking = selection !== null
  const selected = picking ? tasks.filter((task) => selection.has(task.id)) : []
  const all = selected.length > 0 && selected.length === tasks.length
  const canApply = selected.length > 0 && !disabled

  function changeSelection(ids: Set<string> | null) {
    setSelection(ids)
    setResult(null)
    if (!ids)
      requestAnimationFrame(() =>
        trigger.current?.focus({ preventScroll: true })
      )
  }

  useEffect(() => {
    if (!picking || review) return
    function exitOnEscape(event: KeyboardEvent) {
      // On iOS a tap can leave focus on the surrounding tab panel.
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (
        event.target instanceof HTMLElement &&
        (event.target.contains(list.current) ||
          list.current?.contains(event.target))
      ) {
        changeSelection(null)
      }
    }
    window.addEventListener('keydown', exitOnEscape)
    return () => window.removeEventListener('keydown', exitOnEscape)
  }, [picking, review])

  function toggle(id: string) {
    if (!picking) return onSelect(id)
    const ids = new Set(selection)
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    changeSelection(ids)
  }

  function confirm(action: BatchAction) {
    const items = selected.map((task) => ({
      task,
      occurrences: occurrencesByTask.get(task.id) ?? [],
    }))
    setReview({ action, items })
  }

  function finish(outcome: BatchResult) {
    setReview(null)
    setSelection(outcome.failed.size ? new Set(outcome.failed.keys()) : null)
    setResult(outcome)
    requestAnimationFrame(() => {
      resultPanel.current?.focus({ preventScroll: true })
      resultPanel.current?.scrollIntoView({ block: 'nearest' })
    })
  }

  return (
    <>
      <div
        className="td-project-task-list"
        role="list"
        aria-label="项目任务"
        ref={list}
      >
        {!picking ? (
          <header className="td-section-heading project-batch-heading">
            <strong>项目任务</strong>
            <span>
              {project.status === 'active'
                ? '新建任务默认进行中'
                : '当前项目的任务'}
            </span>
            {tasks.length > 0 && (
              <Button
                type="button"
                size="sm"
                ref={trigger}
                variant="outline"
                disabled={disabled}
                onClick={() => {
                  if (selectedTaskID) onSelect(null)
                  changeSelection(new Set())
                }}
              >
                <ListChecks aria-hidden="true" />
                批量操作
              </Button>
            )}
          </header>
        ) : (
          <div role="group" aria-label="批量操作" className="project-batch-bar">
            <div className="project-batch-selection">
              <label>
                <input
                  type="checkbox"
                  autoFocus
                  checked={all}
                  ref={(input) => {
                    if (input) input.indeterminate = !all && selected.length > 0
                  }}
                  onChange={() =>
                    changeSelection(
                      new Set(all ? [] : tasks.map((task) => task.id))
                    )
                  }
                />
                全选
              </label>
              <strong aria-live="polite">已选 {selected.length} 项</strong>
              {filter === 'all' && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    changeSelection(
                      new Set(
                        tasks.filter(isUnfinishedTask).map((task) => task.id)
                      )
                    )
                  }
                >
                  仅选未完成
                </Button>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="退出批量操作"
                title="退出批量操作"
                onClick={() => changeSelection(null)}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="project-batch-actions">
              <Button
                type="button"
                size="sm"
                disabled={!canApply}
                onClick={() => confirm({ kind: 'complete' })}
              >
                <Check aria-hidden="true" />
                完成
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canApply}
                onClick={() => confirm({ kind: 'priority' })}
              >
                <Flag aria-hidden="true" />
                优先级
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canApply}
                onClick={() => confirm({ kind: 'move' })}
              >
                <FolderInput aria-hidden="true" />
                移动
              </Button>
              <NativeSelect
                size="sm"
                aria-label="更多批量操作"
                disabled={!canApply}
                value=""
                onChange={(event) =>
                  confirm({ kind: event.target.value as BatchKind })
                }
              >
                <option value="" disabled>
                  更多
                </option>
                {moreActions.map((kind) => (
                  <option key={kind} value={kind}>
                    {batchLabels[kind]}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        )}
        {(projectTasks.length > 0 || filter !== 'all') && (
          <div
            className="project-task-filters"
            role="group"
            aria-label="按任务状态筛选"
          >
            {projectTaskFilters.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={status === filter}
                onClick={() => {
                  if (status !== filter) onFilterChange(status)
                }}
              >
                {filterLabel(status)} <span>{counts[status]}</span>
              </button>
            ))}
          </div>
        )}
        {result && (
          <div
            className="project-batch-result"
            ref={resultPanel}
            tabIndex={-1}
            role={
              result.failed.size || result.refreshFailed ? 'alert' : 'status'
            }
          >
            <strong>
              批量{batchLabels[result.action.kind]} · 成功 {result.success} 项
              {result.skipped > 0 && `，跳过 ${result.skipped} 项`}
              {result.failed.size > 0 && `，失败 ${result.failed.size} 项`}
            </strong>
            {Array.from(result.failed, ([id, failure]) => (
              <span key={id}>
                {failure.title} · {failure.reason}
              </span>
            ))}
            {result.refreshFailed ? (
              <span>列表刷新失败，请刷新页面核对结果。</span>
            ) : (
              result.failed.size > 0 &&
              canApply && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => confirm(result.action)}
                >
                  重试失败项
                </Button>
              )
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="关闭批量操作结果"
              onClick={() => setResult(null)}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        )}
        {tasks.map((task) => {
          const occurrences = occurrencesByTask.get(task.id) ?? []
          const isSelected = picking
            ? selection.has(task.id)
            : selectedTaskID === task.id
          return (
            <article
              className={`td-project-task ${picking ? 'is-picking' : ''} ${isSelected ? 'is-selected' : ''}`}
              role="listitem"
              tabIndex={picking ? undefined : 0}
              key={task.id}
              onClick={() => toggle(task.id)}
              onKeyDown={(event) => {
                if (
                  event.target === event.currentTarget &&
                  (event.key === 'Enter' || event.key === ' ')
                ) {
                  event.preventDefault()
                  toggle(task.id)
                }
              }}
            >
              {picking && (
                <input
                  type="checkbox"
                  aria-label={`选择${task.title}`}
                  checked={isSelected}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => toggle(task.id)}
                />
              )}
              <div className="td-project-task-title">
                <h3>{task.title}</h3>
                <TaskLifecycleStatusLabel
                  status={task.lifecycle_status}
                  ariaLabel={`${task.title}任务状态`}
                />
              </div>
              <div className="td-project-task-meta">
                <span>{priorityText(task.priority)}</span>
                <span>{projectTaskSchedule(occurrences)}</span>
                <span>{occurrences.length} 次执行</span>
                {!picking && (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    aria-label={`查看${task.title}的执行记录`}
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelect(task.id, true)
                    }}
                  >
                    查看执行记录
                  </Button>
                )}
              </div>
            </article>
          )
        })}
        {!tasks.length && filter !== 'all' && (
          <div className="project-task-filter-empty" aria-live="polite">
            暂无“{filterLabel(filter)}”任务
            <Button
              type="button"
              size="sm"
              variant="link"
              onClick={() => onFilterChange('all')}
            >
              查看全部任务
            </Button>
          </div>
        )}
        {!projectTasks.length && filter === 'all' && (
          <div className="td-empty-state td-project-empty-state">
            <Plus aria-hidden="true" />
            <strong>项目还没有任务</strong>
            <span>先添加一个清晰、可以执行的行动。</span>
            <button type="button" onClick={onCreate}>
              添加第一个任务
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {review && (
        <ProjectTaskBatchDialog
          {...review}
          onClose={() => setReview(null)}
          onDone={finish}
        />
      )}
    </>
  )
}

const terminalStatuses = new Set(['done', 'skipped', 'cancelled'])
function projectTaskSchedule(occurrences: OccurrenceV2[]) {
  const upcoming = occurrences.filter(
    (occurrence) => !terminalStatuses.has(occurrence.execution_status)
  )
  const dated = (upcoming.length > 0 ? upcoming : occurrences)
    .filter(
      (occurrence) => occurrence.planned_start_at || occurrence.planned_date
    )
    .sort((a, b) =>
      (a.planned_start_at ?? a.planned_date ?? '').localeCompare(
        b.planned_start_at ?? b.planned_date ?? ''
      )
    )
  return dated[0] ? formatOccurrenceSchedule(dated[0]) : '未安排日期'
}

function priorityText(priority: number) {
  if (priority >= 3) return '紧急'
  if (priority === 2) return '高优先级'
  if (priority === 1) return '中优先级'
  return '普通'
}
