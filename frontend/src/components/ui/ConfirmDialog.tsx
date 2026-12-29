import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Button } from './button'
import { Modal } from './Modal'

export type ConfirmRequest = {
  message: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

// Replaces window.confirm with an in-app modal so destructive actions stay
// inside the design system and remain testable through accessible roles.
export function useConfirmDialog(): {
  confirm: (request: ConfirmRequest | string) => Promise<boolean>
  confirmDialog: ReactNode
} {
  const [pending, setPending] = useState<ConfirmRequest | null>(null)
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null)

  const confirm = useCallback(
    (request: ConfirmRequest | string) =>
      new Promise<boolean>((resolve) => {
        resolverRef.current?.(false)
        resolverRef.current = resolve
        setPending(typeof request === 'string' ? { message: request } : request)
      }),
    []
  )

  const settle = useCallback((confirmed: boolean) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setPending(null)
    resolve?.(confirmed)
  }, [])

  const confirmDialog = pending ? (
    <Modal className="confirm-dialog" label={pending.message} onClose={() => settle(false)}>
      <div className="confirm-dialog-body">
        <p className="confirm-dialog-message">{pending.message}</p>
        <div className="confirm-dialog-actions">
          <Button type="button" variant="outline" data-modal-autofocus onClick={() => settle(false)}>
            {pending.cancelLabel ?? '取消'}
          </Button>
          <Button
            type="button"
            variant={pending.destructive ? 'destructive' : 'default'}
            onClick={() => settle(true)}
          >
            {pending.confirmLabel ?? '确定'}
          </Button>
        </div>
      </div>
    </Modal>
  ) : null

  return { confirm, confirmDialog }
}