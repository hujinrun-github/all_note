import { useCallback, useEffect, useRef, useState, useId } from 'react'
import { Modal } from './Modal'
import { Button } from './button'

export interface ConfirmRequest {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

interface PendingConfirm extends ConfirmRequest {
  seq: number
  resolve: (value: boolean) => void
}

// Promise-based confirmation dialog built on the shared Modal, so Escape,
// focus containment and focus restoration behave like every other dialog.
export function ConfirmDialog({
  request,
  onSettle,
}: {
  request: PendingConfirm
  onSettle: (value: boolean) => void
}) {
  const titleId = useId()
  return (
    <Modal
      label={request.title}
      labelledBy={titleId}
      onClose={() => onSettle(false)}
      className="confirm-dialog"
    >
      <div className="confirm-dialog-body">
        <h2 id={titleId}>{request.title}</h2>
        {request.message ? (
          <p className="confirm-dialog-message">{request.message}</p>
        ) : null}
        <div className="confirm-dialog-actions">
          <Button
            type="button"
            variant="outline"
            data-modal-autofocus
            onClick={() => onSettle(false)}
          >
            {request.cancelLabel ?? '取消'}
          </Button>
          <Button
            type="button"
            variant={request.destructive ? 'destructive' : 'default'}
            onClick={() => onSettle(true)}
          >
            {request.confirmLabel ?? '确认'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export function useConfirm() {
  const [pending, setPending] = useState<PendingConfirm | null>(null)
  const pendingRef = useRef<PendingConfirm | null>(null)
  const seqRef = useRef(0)

  const confirm = useCallback((request: ConfirmRequest) => {
    // A newer request replaces any pending one, resolving it as cancel so
    // callers never hang on a dialog that was already dismissed.
    pendingRef.current?.resolve(false)
    seqRef.current += 1
    return new Promise<boolean>((resolve) => {
      pendingRef.current = { ...request, seq: seqRef.current, resolve }
      setPending(pendingRef.current)
    })
  }, [])

  const settle = useCallback((value: boolean) => {
    const current = pendingRef.current
    pendingRef.current = null
    setPending(null)
    current?.resolve(value)
  }, [])

  useEffect(() => {
    const ref = pendingRef
    return () => ref.current?.resolve(false)
  }, [])

  const dialog = pending ? (
    <ConfirmDialog key={pending.seq} request={pending} onSettle={settle} />
  ) : null

  return { confirm, dialog }
}