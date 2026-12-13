import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OccurrenceV2, TaskV2 } from '../../api/taskDomain'
import { planTaskAction, type BatchKind } from './projectTaskBatch'

const task: TaskV2 = {
  id: 'task',
  project_id: 'personal',
  title: '整理笔记',
  lifecycle_status: 'active',
  priority: 1,
  sort_order: 0,
  revision: 5,
  schedule_revision: 3,
}
const once: OccurrenceV2 = {
  id: 'once',
  task_id: task.id,
  occurrence_key: 'once',
  revision: 8,
  task_revision: 4,
  generated_schedule_revision: 2,
  schedule_revision: 2,
  execution_status: 'open',
}
const item = { task, occurrences: [once] }
const revisions = { expected_task_revision: 5, expected_schedule_revision: 3 }
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  request
    .mockReset()
    .mockImplementation(async () => Response.json({ data: { task } }))
  vi.stubGlobal('fetch', request)
})
afterEach(() => vi.unstubAllGlobals())

function expectWrite(path: string, method: string, body: unknown) {
  expect(request).toHaveBeenCalledTimes(1)
  const [url, init] = request.mock.calls[0]
  expect(url).toBe(path)
  expect(init?.method).toBe(method)
  expect(JSON.parse(String(init?.body))).toEqual(body)
}

describe('project task batch', () => {
  it('completes a single occurrence with the current task and schedule revisions', async () => {
    await planTaskAction(item, { kind: 'complete' }).run?.()
    expectWrite('/api/task-occurrences/once/complete', 'POST', {
      ...revisions,
      expected_occurrence_revisions: { once: 8 },
    })
  })
  it('does not complete a series, ambiguous or terminal executions, or gated tasks', () => {
    for (const occurrences of [
      [],
      [once, once],
      [{ ...once, recurring: true }],
      [{ ...once, recurrence_type: 'daily' as const }],
      [{ ...once, execution_status: 'done' as const }],
    ]) {
      expect(
        planTaskAction({ task, occurrences }, { kind: 'complete' }).run
      ).toBeUndefined()
    }
    expect(
      planTaskAction(
        {
          ...item,
          task: {
            ...task,
            completion_requirements: [
              { id: 'check', kind: 'check', title: '复习', completed: false },
            ],
          },
        },
        { kind: 'complete' }
      ).skip
    ).toMatch(/必选项/)
    expect(request).not.toHaveBeenCalled()
  })
  it('allows a zero priority and only patches the requested field', async () => {
    expect(
      planTaskAction(item, { kind: 'priority', value: '1' }).run
    ).toBeUndefined()
    await planTaskAction(item, { kind: 'priority', value: '0' }).run?.()
    expectWrite('/api/tasks/task', 'PATCH', { ...revisions, priority: 0 })
  })
  it('moves a task without silently dropping roadmap associations', async () => {
    const action = { kind: 'move', value: 'study' } as const
    expect(
      planTaskAction(
        { ...item, task: { ...task, roadmap_node_id: 'node' } },
        action
      ).skip
    ).toMatch(/路线图/)
    expect(
      planTaskAction(item, { kind: 'move', value: 'personal' }).run
    ).toBeUndefined()
    await planTaskAction(item, action).run?.()
    expectWrite('/api/tasks/task', 'PATCH', {
      ...revisions,
      project_id: 'study',
    })
  })
  it.each([
    ['publish', 'draft'],
    ['pause', 'active'],
    ['resume', 'paused'],
    ['restore', 'cancelled'],
    ['cancel', 'paused'],
    ['archive', 'completed'],
    ['delete', 'archived'],
  ] as const)(
    'sends a versioned %s command for a %s task',
    async (kind, status) => {
      const occurrences = [once, { ...once, id: 'other', revision: 3 }]
      await planTaskAction(
        { task: { ...task, lifecycle_status: status }, occurrences },
        { kind }
      ).run?.()
      const suffix = kind === 'delete' ? '' : '/' + kind
      expectWrite(
        '/api/tasks/task' + suffix,
        kind === 'delete' ? 'DELETE' : 'POST',
        {
          ...revisions,
          expected_occurrence_revisions: [
            'cancel',
            'archive',
            'delete',
          ].includes(kind)
            ? { once: 8, other: 3 }
            : {},
        }
      )
    }
  )
  it('skips invalid lifecycle transitions instead of issuing them', () => {
    const invalid: BatchKind[] = ['publish', 'resume', 'restore']
    for (const kind of invalid)
      expect(planTaskAction(item, { kind }).run).toBeUndefined()
    const archived = {
      ...item,
      task: { ...task, lifecycle_status: 'archived' as const },
    }
    for (const kind of [
      'complete',
      'pause',
      'cancel',
      'archive',
      'move',
      'priority',
    ] as const)
      expect(planTaskAction(archived, { kind, value: '2' }).run).toBeUndefined()
    expect(request).not.toHaveBeenCalled()
  })
})
