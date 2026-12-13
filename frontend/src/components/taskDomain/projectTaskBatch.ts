import * as api from '../../api/taskDomain'
import {
  occurrenceCommandVariables,
  taskRevisions,
} from '../../utils/occurrenceCommands'
import { taskCompletionProgress } from './TaskCompletionGate'

export const batchLabels = {
  complete: '完成',
  priority: '修改优先级',
  move: '移动到项目',
  publish: '发布',
  pause: '暂停',
  resume: '继续',
  cancel: '取消任务',
  restore: '恢复',
  archive: '归档',
  delete: '永久删除',
} as const

export type BatchKind = keyof typeof batchLabels
export interface BatchAction {
  kind: BatchKind
  value?: string
}

export interface BatchItem {
  task: api.TaskV2
  occurrences: api.OccurrenceV2[]
}

const commands = {
  publish: api.publishTaskDefinition,
  pause: api.pauseTaskDefinition,
  resume: api.resumeTaskDefinition,
  cancel: api.cancelTaskDefinition,
  restore: api.restoreTaskDefinition,
  archive: api.archiveTaskDefinition,
  delete: api.deleteTaskDefinition,
}

// Validate and execute the same snapshot, even if a refetch occurs during review.
export function planTaskAction(
  { task, occurrences }: BatchItem,
  { kind, value }: BatchAction
) {
  const status = task.lifecycle_status
  if (kind === 'complete') {
    if (status !== 'active') return { skip: '仅可完成进行中的任务' }
    const occurrence = occurrences[0]
    if (!occurrence) return { skip: '暂无执行记录' }
    if (
      occurrences.length !== 1 ||
      occurrence.recurring ||
      (occurrence.recurrence_type && occurrence.recurrence_type !== 'none')
    )
      return { skip: '请在执行记录中逐次完成' }
    if (!['open', 'active', 'blocked'].includes(occurrence.execution_status))
      return { skip: '本次执行已结束' }
    if (taskCompletionProgress(task).remaining > 0)
      return { skip: '还有未完成的必选项' }
    const { occurrenceID, expectedRevisions } = occurrenceCommandVariables(
      task,
      occurrence,
      'task'
    )
    return {
      run: () => api.completeOccurrence(occurrenceID, expectedRevisions),
    }
  }

  if (status === 'archived' && kind !== 'delete') return { skip: '已归档' }
  if (kind === 'priority' || kind === 'move') {
    if (kind === 'move' && task.roadmap_node_id)
      return { skip: '已关联路线图，需先解除关联' }
    if (!value)
      return { skip: kind === 'move' ? '请选择目标项目' : '请选择优先级' }
    if (kind === 'move' && task.project_id === value)
      return { skip: '已在目标项目中' }
    if (kind === 'priority' && task.priority === Number(value))
      return { skip: '优先级相同' }
    return {
      run: () =>
        api.updateTaskDefinition(task.id, {
          expected_task_revision: task.revision,
          expected_schedule_revision: task.schedule_revision,
          ...(kind === 'priority'
            ? { priority: Number(value) }
            : { project_id: value }),
        }),
    }
  }

  if (kind === 'publish' && status !== 'draft') return { skip: '仅可发布草稿' }
  if (kind === 'pause' && status !== 'active')
    return { skip: '仅可暂停进行中的任务' }
  if (kind === 'resume' && status !== 'paused')
    return { skip: '仅可继续已暂停的任务' }
  if (kind === 'restore' && status !== 'cancelled')
    return { skip: '仅可恢复已取消的任务' }
  if (kind === 'cancel' && !['draft', 'active', 'paused'].includes(status))
    return { skip: '任务已结束' }
  return {
    run: () => commands[kind](task.id, taskRevisions(task, occurrences)),
  }
}

export function taskBatchError(error: unknown) {
  if (error instanceof api.TaskDomainRevisionConflictError)
    return '任务有更新，请核对后重试'
  if (error instanceof api.TaskDomainAPIError) {
    if (error.code === 'task_requirements_incomplete')
      return '还有未完成的必选项'
    if (error.status === 403) return '没有操作权限'
    if (error.status === 404) return '任务已不存在'
  }
  return '操作失败，请重试'
}
