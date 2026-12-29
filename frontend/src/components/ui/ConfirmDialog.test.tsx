import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { useConfirmDialog, type ConfirmRequest } from './ConfirmDialog'

function Harness({
  results,
  request,
}: {
  results: boolean[]
  request: ConfirmRequest | string
}) {
  const { confirm, confirmDialog } = useConfirmDialog()
  return (
    <>
      <button
        type="button"
        onClick={() => {
          void confirm(request).then((ok) => results.push(ok))
        }}
      >
        open
      </button>
      {confirmDialog}
    </>
  )
}

function TwoStepHarness({ results }: { results: boolean[] }) {
  const { confirm, confirmDialog } = useConfirmDialog()
  return (
    <>
      <button
        type="button"
        onClick={() => {
          void confirm('第一个问题').then((ok) => results.push(ok))
        }}
      >
        first
      </button>
      <button
        type="button"
        onClick={() => {
          void confirm('第二个问题').then((ok) => results.push(ok))
        }}
      >
        second
      </button>
      {confirmDialog}
    </>
  )
}

describe('useConfirmDialog', () => {
  it('resolves false when the request is cancelled', async () => {
    const results: boolean[] = []
    const user = userEvent.setup()
    render(<Harness results={results} request="确定删除吗？" />)

    await user.click(screen.getByRole('button', { name: 'open' }))
    const dialog = await screen.findByRole('dialog', { name: '确定删除吗？' })
    expect(screen.getByText('确定删除吗？')).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: '取消' }))

    await waitFor(() => expect(results).toEqual([false]))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('resolves true when the request is confirmed', async () => {
    const results: boolean[] = []
    const user = userEvent.setup()
    render(<Harness results={results} request="确定删除吗？" />)

    await user.click(screen.getByRole('button', { name: 'open' }))
    const dialog = await screen.findByRole('dialog', { name: '确定删除吗？' })
    await user.click(within(dialog).getByRole('button', { name: '确定' }))

    await waitFor(() => expect(results).toEqual([true]))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('honours custom confirm and cancel labels', async () => {
    const results: boolean[] = []
    const user = userEvent.setup()
    render(
      <Harness
        results={results}
        request={{ message: '删除同步目标？', confirmLabel: '确认删除', cancelLabel: '算了' }}
      />
    )

    await user.click(screen.getByRole('button', { name: 'open' }))
    const dialog = await screen.findByRole('dialog', { name: '删除同步目标？' })
    expect(within(dialog).queryByRole('button', { name: '确定' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '算了' }))

    await waitFor(() => expect(results).toEqual([false]))
  })

  it('resolves a replaced pending request as false', async () => {
    const results: boolean[] = []
    const user = userEvent.setup()
    render(<TwoStepHarness results={results} />)

    await user.click(screen.getByRole('button', { name: 'first' }))
    expect(await screen.findByRole('dialog', { name: '第一个问题' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'second' }))
    expect(await screen.findByRole('dialog', { name: '第二个问题' })).toBeVisible()
    expect(screen.queryByRole('dialog', { name: '第一个问题' })).not.toBeInTheDocument()

    const dialog = screen.getByRole('dialog', { name: '第二个问题' })
    await user.click(within(dialog).getByRole('button', { name: '确定' }))

    await waitFor(() => expect(results).toEqual([false, true]))
  })
})