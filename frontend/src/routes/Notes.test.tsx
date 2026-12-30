import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Notes from './Notes'
import { deleteNote, getNotes } from '../api/notes'
import { useCreateNote } from '../hooks/useNotes'
import { useProjects } from '../hooks/useTaskDomain'

vi.mock('../api/notes', () => ({
  getNotes: vi.fn(),
  deleteNote: vi.fn(),
}))

vi.mock('../hooks/useNotes', () => ({
  useCreateNote: vi.fn(),
}))

vi.mock('../hooks/useTaskDomain', () => ({
  useProjects: vi.fn(),
}))

function renderNotes() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <Notes />
      </QueryClientProvider>
    </MemoryRouter>
  )
}

function noteStub(id: string, title: string) {
  return {
    id,
    title,
    body: `${title}正文`,
    folder_id: '__uncategorized',
    tags: '[]',
    projects: null,
    created_at: 100,
    updated_at: 200,
  }
}

describe('Notes library', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useProjects).mockReturnValue({
      data: [
        {
          id: 'project-ai',
          name: 'AI 学习',
          kind: 'learning',
          horizon: 'long',
          status: 'active',
          revision: 2,
        },
      ],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof useProjects>)
    vi.mocked(useCreateNote).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useCreateNote>)
    vi.mocked(getNotes).mockResolvedValue({
      notes: [
        {
          id: 'note-1',
          title: '第一篇',
          body: '第一篇正文',
          folder_id: '__uncategorized',
          tags: '[]',
          projects: null,
          created_at: 100,
          updated_at: 200,
        },
        {
          id: 'note-2',
          title: '第二篇',
          body: '第二篇正文\n\n另起一段',
          folder_id: '__uncategorized',
          tags: null,
          projects: [],
          created_at: 90,
          updated_at: 190,
        },
      ],
      pagination: { page: 1, page_size: 100, total: 2, total_pages: 1 },
    } as unknown as Awaited<ReturnType<typeof getNotes>>)
  })

  it('handles legacy null fields and changes the detail preview without navigating', async () => {
    const user = userEvent.setup()
    renderNotes()

    expect(await screen.findByRole('heading', { name: '第一篇' })).toBeVisible()
    expect(document.querySelector('.note-detail-body')).toHaveTextContent(
      '第一篇正文'
    )

    await user.click(screen.getByRole('button', { name: /第二篇.*第二篇正文/ }))

    expect(screen.getByRole('heading', { name: '第二篇' })).toBeVisible()
    expect(document.querySelector('.note-detail-body')).toHaveTextContent(
      '第二篇正文'
    )
    expect(
      screen.getByRole('button', { name: /第二篇.*第二篇正文/ })
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /AI 学习/ })).toBeVisible()
  })

  it('shows clean text for ordered lists containing ruby annotations', async () => {
    vi.mocked(getNotes).mockResolvedValue({
      notes: [
        {
          id: 'note-ruby',
          title: 'QA 自动注音验证',
          body: '1. すぐ｜近《ちか》く、｜日本語《にほんご》を｜勉強《べんきょう》する。\n2.',
          folder_id: '__uncategorized',
          tags: '[]',
          projects: [],
          created_at: 100,
          updated_at: 200,
        },
      ],
      pagination: { page: 1, page_size: 100, total: 1, total_pages: 1 },
    } as unknown as Awaited<ReturnType<typeof getNotes>>)

    renderNotes()

    expect(
      await screen.findByRole('heading', { name: 'QA 自动注音验证' })
    ).toBeVisible()
    expect(document.querySelector('.note-row-preview')).toHaveTextContent(
      'すぐ近く、日本語を勉強する。'
    )
    expect(document.querySelector('.note-detail-body')).toHaveTextContent(
      'すぐ近く、日本語を勉強する。'
    )
    expect(document.querySelector('.note-row-preview')).not.toHaveTextContent(
      '1.'
    )
    expect(document.querySelector('.note-row-preview')).not.toHaveTextContent(
      '2.'
    )
    expect(document.querySelector('.note-row-preview')).not.toHaveTextContent(
      'ちか'
    )
  })

  it('preserves paragraphs in focus mode and restores the selected note with Escape', async () => {
    const user = userEvent.setup()
    renderNotes()
    await screen.findByRole('heading', { name: '第一篇' })
    await user.click(screen.getByRole('button', { name: /第二篇.*第二篇正文/ }))
    await user.click(screen.getByRole('button', { name: '专注阅读' }))
    expect(screen.queryByLabelText('笔记分类')).not.toBeInTheDocument()
    expect(document.querySelector('.note-detail-body')?.textContent).toBe(
      '第二篇正文\n\n另起一段'
    )
    await user.keyboard('{Escape}')
    expect(screen.getByLabelText('笔记分类')).toBeVisible()
    expect(screen.getByRole('heading', { name: '第二篇' })).toBeVisible()
    expect(screen.getByRole('button', { name: '专注阅读' })).toHaveFocus()
  })

  it('creates a note in the selected project', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'new-note' })
    vi.mocked(useCreateNote).mockReturnValue({
      mutateAsync: create,
      isPending: false,
    } as unknown as ReturnType<typeof useCreateNote>)
    const user = userEvent.setup()
    renderNotes()

    await screen.findByRole('heading', { name: '第一篇' })
    await user.click(screen.getByRole('button', { name: /AI 学习/ }))
    await user.click(screen.getByRole('button', { name: '新建笔记' }))

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ project_ids: ['project-ai'] })
    )
  })

  it('loads the next server page when more notes remain', async () => {
    const user = userEvent.setup()
    vi.mocked(getNotes)
      .mockResolvedValueOnce({
        notes: [noteStub('note-1', '第一篇'), noteStub('note-2', '第二篇')],
        pagination: { page: 1, page_size: 2, total: 5 },
      } as unknown as Awaited<ReturnType<typeof getNotes>>)
      .mockResolvedValueOnce({
        notes: [noteStub('note-3', '第三篇')],
        pagination: { page: 2, page_size: 2, total: 5 },
      } as unknown as Awaited<ReturnType<typeof getNotes>>)
    renderNotes()

    expect(
      await screen.findByRole('button', { name: /第一篇.*第一篇正文/ })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: '加载更多' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: '加载更多' }))

    expect(
      await screen.findByRole('button', { name: /第三篇.*第三篇正文/ })
    ).toBeVisible()
    expect(getNotes).toHaveBeenCalledTimes(2)
    expect(getNotes).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 })
    )
    expect(screen.getByRole('button', { name: '加载更多' })).toBeVisible()
  })

  it('requires in-app confirmation before deleting a note', async () => {
    const user = userEvent.setup()
    renderNotes()
    await screen.findByRole('heading', { name: '第一篇' })

    await user.click(screen.getByRole('button', { name: '删除笔记 第一篇' }))
    const cancelDialog = await screen.findByRole('dialog', { name: /确定删除“第一篇”吗？/ })
    await user.click(within(cancelDialog).getByRole('button', { name: '取消' }))
    expect(deleteNote).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: '删除笔记 第一篇' }))
    const confirmDialog = await screen.findByRole('dialog', { name: /确定删除“第一篇”吗？/ })
    await user.click(within(confirmDialog).getByRole('button', { name: '确认删除' }))

    await waitFor(() => expect(deleteNote).toHaveBeenCalledWith('note-1'))
  })

  it('announces a failed note delete with role=alert', async () => {
    vi.mocked(deleteNote).mockRejectedValueOnce(new Error('request failed'))
    const user = userEvent.setup()
    renderNotes()
    await screen.findByRole('heading', { name: '第一篇' })

    await user.click(screen.getByRole('button', { name: '删除笔记 第一篇' }))
    const dialog = await screen.findByRole('dialog', { name: /确定删除“第一篇”吗？/ })
    await user.click(within(dialog).getByRole('button', { name: '确认删除' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '删除笔记失败，请稍后重试。'
    )
  })

  it('shows an error when note creation fails', async () => {
    vi.mocked(useCreateNote).mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(new Error('request failed')),
      isPending: false,
    } as unknown as ReturnType<typeof useCreateNote>)
    const user = userEvent.setup()
    renderNotes()

    await screen.findByRole('heading', { name: '第一篇' })
    await user.click(screen.getByRole('button', { name: '新建笔记' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '新建笔记失败，请稍后重试。'
    )
  })
})
