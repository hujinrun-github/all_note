import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useConfirm } from './ConfirmDialog'

function Harness({
  onResult,
  request,
}: {
  onResult: (value: boolean) => void
  request: Parameters<ReturnType<typeof useConfirm>['confirm']>[0]
}) {
  const { confirm, dialog } = useConfirm()
  return (
    <>
      <button type="button" onClick={() => void confirm(request).then(onResult)}>
        打开确认
      </button>
      {dialog}
    </>
  )
}

describe('useConfirm', () => {
  it('resolves true when the confirm button is clicked', async () => {
    const onResult = vi.fn()
    render(
      <Harness
        onResult={onResult}
        request={{
          title: '测试确认',
          message: '测试内容',
          confirmLabel: '继续操作',
          cancelLabel: '算了',
        }}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: '打开确认' }))
    expect(await screen.findByText('测试确认')).toBeVisible()
    expect(screen.getByText('测试内容')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: '继续操作' }))

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
    await waitFor(() => expect(screen.queryByText('测试确认')).not.toBeInTheDocument())
  })

  it('resolves false when the cancel button is clicked', async () => {
    const onResult = vi.fn()
    render(
      <Harness
        onResult={onResult}
        request={{ title: '测试确认', confirmLabel: '继续操作', cancelLabel: '算了' }}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: '打开确认' }))
    expect(await screen.findByText('测试确认')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: '算了' }))

    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false))
    await waitFor(() => expect(screen.queryByText('测试确认')).not.toBeInTheDocument())
  })

  it('focuses the cancel button by default', async () => {
    const onResult = vi.fn()
    render(
      <Harness
        onResult={onResult}
        request={{ title: '测试确认', confirmLabel: '继续操作' }}
      />,
    )

    await userEvent.click(screen.getByRole('button', { name: '打开确认' }))
    await screen.findByText('测试确认')
    expect(screen.getByRole('button', { name: '取消' })).toHaveFocus()
  })

  it('uses default labels when none are provided', async () => {
    const onResult = vi.fn()
    render(<Harness onResult={onResult} request={{ title: '测试确认' }} />)

    await userEvent.click(screen.getByRole('button', { name: '打开确认' }))
    expect(await screen.findByRole('button', { name: '取消' })).toBeVisible()
    expect(screen.getByRole('button', { name: '确认' })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: '取消' }))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false))
  })
})