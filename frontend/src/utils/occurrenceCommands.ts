import type { OccurrenceV2, TaskV2 } from '../api/taskDomain'

export function occurrenceCommandVariables(
  task: TaskV2,
  occurrence: OccurrenceV2,
  revisionSource: 'occurrence' | 'task' = 'occurrence'
) {
  return {
    projectID: occurrence.project_id ?? task.project_id,
    taskID: task.id,
    occurrenceID: occurrence.id,
    expectedRevisions: {
      expected_task_revision:
        revisionSource === 'task'
          ? task.revision
          : (occurrence.task_revision ?? task.revision),
      expected_schedule_revision:
        revisionSource === 'task'
          ? task.schedule_revision
          : (occurrence.schedule_revision ?? task.schedule_revision),
      expected_occurrence_revisions: {
        [occurrence.id]: occurrence.revision,
      },
    },
  }
}

export function taskRevisions(task: TaskV2, occurrences: OccurrenceV2[]) {
  return {
    expected_task_revision: task.revision,
    expected_schedule_revision: task.schedule_revision,
    expected_occurrence_revisions: Object.fromEntries(
      occurrences.map(({ id, revision }) => [id, revision])
    ),
  }
}
