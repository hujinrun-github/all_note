import { useQueryClient } from '@tanstack/react-query'
import { Check, Minus } from 'lucide-react'
import { useRef, useState } from 'react'
import { taskDomainQueryKeys, useProjects } from '../../hooks/useTaskDomain'
import { workspaceQueryKeys } from '../../hooks/useWorkspace'
import { Button } from '../ui/button'
import { Modal } from '../ui/Modal'
import { NativeSelect } from '../ui/native-select'
import {
  batchLabels,
  planTaskAction,
  taskBatchError,
  type BatchAction,
  type BatchItem,
} from './projectTaskBatch'

export interface BatchResult {
  action: BatchAction
  success: number
  skipped: number
  failed: Map<string, { title: string; reason: string }>
  refreshFailed: boolean
}

interface BatchDialogProps {
  items: BatchItem[]
  action: BatchAction
  onClose: () => void
  onDone: (result: BatchResult) => void
}

const guidance = {
  complete: '重复任务或有多次执行的任务，请在执行记录中逐次完成。',
  priority: '修改所选任务的优先级，原有日程保持不变。',
  move: '任务和执行记录将一起移到目标项目。',
  publish: '发布后，草稿将变为进行中。',
  pause: '暂停生成后续执行，已有的执行记录仍可处理。',
  resume: '已暂停的任务将继续进行。',
  cancel: '取消整项任务及其未结束的执行。',
  restore: '已取消的任务将恢复为进行中。',
  archive: '归档整项任务并保留历史记录。未结束的执行将被取消。',
  delete: '将永久删除任务及其全部执行记录。此操作无法撤销。',
}

export function ProjectTaskBatchDialog({
  items,
  action,
  onClose,
  onDone,
}: BatchDialogProps) {
  const client = useQueryClient()
  const { kind } = action
  const [value, setValue] = useState(action.value ?? '')
  const [acknowledged, setAcknowledged] = useState(false)
  const [processed, setProcessed] = useState<number | null>(null)
  const locked = useRef(false)
  const busy = processed !== null
  const projects = useProjects({}, { enabled: kind === 'move' })
  const targets = (projects.data ?? []).filter(
    (project) =>
      project.id !== items[0].task.project_id &&
      project.status !== 'completed' &&
      project.status !== 'archived' &&
      project.system_role !== 'inbox'
  )
  const destructive = kind === 'delete'
  const needsChoice = kind === 'move' || kind === 'priority'
  const ready =
    kind === 'move'
      ? !projects.isError && targets.some((project) => project.id === value)
      : !needsChoice || value !== ''
  const plan = items.map((item) => ({
    task: item.task,
    ...planTaskAction(item, { kind, value }),
  }))
  const eligible = plan.filter((item) => item.run !== undefined)
  const allowed = ready && eligible.length > 0 && (!destructive || acknowledged)
  const label = '批量' + batchLabels[kind]

  async function submit() {
    if (locked.current || !allowed) return
    locked.current = true
    setProcessed(0)
    const failed: BatchResult['failed'] = new Map()
    // Each v2 command has its own revision guard. Never replay successful writes.
    for (const [index, entry] of eligible.entries()) {
      try {
        await entry.run()
      } catch (error) {
        failed.set(entry.task.id, {
          title: entry.task.title,
          reason: taskBatchError(error),
        })
      }
      setProcessed(index + 1)
    }
    const roots = [
      taskDomainQueryKeys.tasks(),
      taskDomainQueryKeys.occurrences(),
      taskDomainQueryKeys.projects(),
      taskDomainQueryKeys.calendar(),
      workspaceQueryKeys.all,
    ]
    const refreshed = await Promise.allSettled(
      roots.map((queryKey) =>
        client.invalidateQueries({ queryKey }, { throwOnError: true })
      )
    )
    onDone({
      action: { kind, value },
      success: eligible.length - failed.size,
      skipped: items.length - eligible.length,
      failed,
      refreshFailed: refreshed.some((result) => result.status === 'rejected'),
    })
  }

  return (
    <Modal
      label={label}
      onClose={() => {
        if (!locked.current) onClose()
      }}
      className="project-batch-dialog"
    >
      <div className="project-batch-review">
        <header>
          <h2>{label}</h2>
          <p className={destructive ? 'is-danger' : ''}>{guidance[kind]}</p>
        </header>
        {needsChoice && (
          <label className="project-batch-choice">
            {kind === 'move' ? '目标项目' : '优先级'}
            <NativeSelect
              value={value}
              onChange={(event) => setValue(event.target.value)}
              disabled={busy || (kind === 'move' && !targets.length)}
              data-modal-autofocus
            >
              {kind === 'move' ? (
                <>
                  <option value="">
                    {projects.isLoading
                      ? '正在加载项目…'
                      : projects.isError
                        ? '项目加载失败'
                        : targets.length
                          ? '请选择目标项目'
                          : '暂无可移动的项目'}
                  </option>
                  {targets.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </>
              ) : (
                <>
                  <option value="">请选择优先级</option>
                  <option value="3">紧急</option>
                  <option value="2">高优先级</option>
                  <option value="1">中优先级</option>
                  <option value="0">普通</option>
                </>
              )}
            </NativeSelect>
            {kind === 'move' && projects.isError && (
              <Button variant="outline" onClick={() => projects.refetch()}>
                重新加载项目
              </Button>
            )}
          </label>
        )}
        <div>
          <strong aria-live="polite">
            {ready
              ? `可处理 ${eligible.length} 项，跳过 ${items.length - eligible.length} 项`
              : `已选 ${items.length} 项`}
          </strong>
          <ul aria-label="操作预览" tabIndex={0}>
            {plan.map((entry) => (
              <li
                key={entry.task.id}
                className={ready && entry.skip ? 'is-skipped' : ''}
              >
                {ready &&
                  (entry.skip ? (
                    <Minus aria-hidden="true" />
                  ) : (
                    <Check aria-hidden="true" />
                  ))}
                <span>{entry.task.title}</span>
                {ready && entry.skip && <small>跳过 · {entry.skip}</small>}
              </li>
            ))}
          </ul>
        </div>
        {destructive && (
          <label className="is-danger">
            <input
              type="checkbox"
              disabled={busy}
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
            />
            我已确认永久删除以上 {eligible.length} 项任务
          </label>
        )}
        <footer>
          <Button
            variant="outline"
            disabled={busy}
            onClick={onClose}
            data-modal-autofocus={!needsChoice || undefined}
          >
            返回
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            disabled={busy || !allowed}
            onClick={submit}
          >
            {busy
              ? processed === eligible.length
                ? '正在刷新…'
                : `正在处理 ${processed} / ${eligible.length}`
              : '确认' + batchLabels[kind]}
          </Button>
        </footer>
      </div>
    </Modal>
  )
}
