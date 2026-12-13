import type { TaskLifecycleStatus, TaskV2 } from '../../api/taskDomain'

export const projectTaskFilters = [
  'all',
  'unfinished',
  'active',
  'completed',
  'draft',
  'paused',
  'cancelled',
  'archived',
] as const satisfies readonly ('all' | 'unfinished' | TaskLifecycleStatus)[]

export type ProjectTaskFilter = (typeof projectTaskFilters)[number]

export function parseProjectTaskFilter(
  value: string | null
): ProjectTaskFilter {
  return projectTaskFilters.find((filter) => filter === value) ?? 'all'
}

export function isUnfinishedTask(task: TaskV2) {
  return ['draft', 'active', 'paused'].includes(task.lifecycle_status)
}

export function matchesProjectTaskFilter(
  task: TaskV2,
  filter: ProjectTaskFilter
) {
  if (filter === 'all') return true
  if (filter === 'unfinished') return isUnfinishedTask(task)
  return task.lifecycle_status === filter
}

export function projectTaskCounts(tasks: TaskV2[]) {
  const counts: Record<ProjectTaskFilter, number> = {
    all: tasks.length,
    unfinished: 0,
    active: 0,
    completed: 0,
    draft: 0,
    paused: 0,
    cancelled: 0,
    archived: 0,
  }
  for (const task of tasks) {
    counts[task.lifecycle_status]++
    if (isUnfinishedTask(task)) counts.unfinished++
  }
  return counts
}
