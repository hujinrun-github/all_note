import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { APIError } from '../../api/client'
import type { SyncTarget } from '../../api/sync'
import * as syncApi from '../../api/sync'
import { SyncSettingsPanel } from './SyncSettingsPanel'

vi.mock('../../api/sync')

vi.mock('./ObsidianSyncPanel', () => ({
  ObsidianSyncPanel: () => <div>Obsidian 面板</div>,
}))

vi.mock('./NotionSyncPanel', () => ({
  NotionSyncPanel: () => (
    <label>
      Notion 草稿
      <input aria-label="Notion 草稿" />
    </label>
  ),
}))

const targets: SyncTarget[] = [
  {
    id: 'obs-1',
    type: 'obsidian',
    name: 'Work Vault',
    vault_path: 'D:\\Vault',
    base_folder: 'FlowSpace',
    config_json: '{}',
    enabled: true,
    auto_sync: false,
    is_default: true,
    created_at: 1,
    updated_at: 1,
  },
  {
    id: 'notion-1',
    type: 'notion',
    name: 'Personal Notion',
    vault_path: '',
    base_folder: '',
    config_json: '{"data_source_id":"ds-1"}',
    enabled: true,
    auto_sync: false,
    is_default: false,
    created_at: 1,
    updated_at: 1,
  },
]

function renderPanel(props: { onClose?: () => void; open?: boolean } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return render(<SyncSettingsPanel onClose={props.onClose ?? vi.fn()} open={props.open ?? true} />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  })
}

describe('SyncSettingsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(syncApi.getSyncTargets).mockResolvedValue(targets)
    vi.mocked(syncApi.saveSyncTarget).mockImplementation(async (input) => ({
      ...targets.find((target) => target.id === input.id)!,
      ...input,
      id: input.id ?? 'new-target',
      type: input.type ?? 'obsidian',
      config_json: input.config_json ?? '{}',
      is_default: input.is_default ?? false,
      created_at: 1,
      updated_at: 2,
    }))
    vi.mocked(syncApi.deleteSyncTarget).mockResolvedValue(undefined)
  })

  it('uses Chinese labels for the sync settings modal', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<SyncSettingsPanel onClose={onClose} />, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    })

    expect(screen.getByText('同步')).toBeVisible()
    expect(screen.getByRole('heading', { name: '同步设置' })).toBeVisible()
    expect(screen.getByRole('tablist', { name: '同步目标类型' })).toBeVisible()
    expect(screen.getByRole('tabpanel', { name: 'Obsidian 同步设置' })).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Notion' }))
    expect(screen.getByRole('tabpanel', { name: 'Notion 同步设置' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: '关闭同步设置面板' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('keeps the sync settings panel open when the backdrop is clicked', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    const { container } = renderPanel({ onClose })

    const overlay = container.querySelector('.sync-overlay')
    expect(overlay).not.toBeNull()
    await user.click(overlay!)

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: '同步设置' })).toBeVisible()
  })

  it('keeps unsaved form content when hidden and reopened', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { container, rerender } = render(<SyncSettingsPanel onClose={vi.fn()} open />, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    })

    await user.click(screen.getByRole('tab', { name: 'Notion' }))
    await user.type(screen.getByLabelText('Notion 草稿'), 'draft-source-id')

    rerender(<SyncSettingsPanel onClose={vi.fn()} open={false} />)
    expect(container.querySelector('.sync-overlay')).toHaveAttribute('hidden')

    rerender(<SyncSettingsPanel onClose={vi.fn()} open />)
    expect(screen.getByLabelText('Notion 草稿')).toHaveValue('draft-source-id')
    expect(screen.getByRole('tabpanel', { name: 'Notion 同步设置' })).toBeVisible()
  })

  it('marks one default target per type', async () => {
    renderPanel()

    expect(await screen.findByText('Work Vault')).toBeVisible()
    expect(screen.getByText('默认')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: '设为默认 Personal Notion' }))

    await waitFor(() => expect(syncApi.saveSyncTarget).toHaveBeenCalledTimes(1))
    expect(vi.mocked(syncApi.saveSyncTarget).mock.calls[0][0]).toEqual(
      expect.objectContaining({
        id: 'notion-1',
        type: 'notion',
        is_default: true,
      }),
    )
  })

  it('shows target identity locked error', async () => {
    vi.mocked(syncApi.saveSyncTarget).mockRejectedValueOnce(new APIError(409, 'target_identity_locked', 'locked'))
    renderPanel()

    await userEvent.click(await screen.findByRole('button', { name: '设为默认 Personal Notion' }))

    expect(await screen.findByText('同步目标已被使用，不能修改外部身份字段')).toBeVisible()
  })

  it('deletes unused target', async () => {
    renderPanel()

    await userEvent.click(await screen.findByRole('button', { name: '删除同步目标 Personal Notion' }))
    const dialog = await screen.findByRole('dialog', { name: /确定删除同步目标 Personal Notion 吗？/ })
    await userEvent.click(within(dialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => expect(syncApi.deleteSyncTarget).toHaveBeenCalledWith('notion-1'))
  })

  it('keeps the target listed when the delete confirmation is cancelled', async () => {
    renderPanel()

    await userEvent.click(await screen.findByRole('button', { name: '删除同步目标 Personal Notion' }))
    const dialog = await screen.findByRole('dialog', { name: /确定删除同步目标 Personal Notion 吗？/ })
    await userEvent.click(within(dialog).getByRole('button', { name: '取消' }))

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: /确定删除同步目标 Personal Notion 吗？/ })
      ).not.toBeInTheDocument()
    )
    expect(syncApi.deleteSyncTarget).not.toHaveBeenCalled()
  })

  it('announces a failed delete with role=alert', async () => {
    vi.mocked(syncApi.deleteSyncTarget).mockRejectedValueOnce(new APIError(500, 'delete_failed', '删除失败'))
    renderPanel()

    await userEvent.click(await screen.findByRole('button', { name: '删除同步目标 Personal Notion' }))
    const dialog = await screen.findByRole('dialog', { name: /确定删除同步目标 Personal Notion 吗？/ })
    await userEvent.click(within(dialog).getByRole('button', { name: '确认删除' }))

    expect(await screen.findByRole('alert')).toBeVisible()
  })
})
