import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type PropsWithChildren, type Ref } from 'react'
import { Sheet } from 'glisse'
import type { ModalHandle } from './use-modal-dismiss'

// A sheet from the bottom edge: Glisse's iOS 26 Sheet, which opens as a native modal <dialog> in the
// top layer, traps focus, and is dragged, Escape'd or tapped outside to close. The contract callers
// rely on stays: mounted means open, and onClose runs once the sheet has finished sliding away,
// whether it was dismissed by a gesture or through the handle's dismiss().
export function ModalShell({
  children,
  className = '',
  labelId,
  material = 'glass',
  onClose,
  ref,
}: PropsWithChildren<{ className?: string; labelId: string; material?: 'glass' | 'content'; onClose: () => void; ref?: Ref<ModalHandle> }>) {
  const [open, setOpen] = useState(true)
  const closing = useRef(false)
  const onCloseRef = useRef(onClose)
  const sheetRef = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { onCloseRef.current = onClose }, [onClose])

  // The native dialog closes after the slide-out; that is when the caller unmounts the sheet.
  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return
    const closed = () => { if (closing.current) onCloseRef.current() }
    sheet.addEventListener('close', closed)
    return () => sheet.removeEventListener('close', closed)
  }, [])

  function dismiss() {
    closing.current = true
    setOpen(false)
  }

  useImperativeHandle(ref, () => ({ dismiss }))

  return (
    <Sheet
      aria-labelledby={labelId}
      className={`modal-sheet${material === 'content' ? ' modal-sheet--content' : ''}`}
      onOpenChange={(next) => { if (!next) dismiss() }}
      open={open}
      ref={sheetRef}
    >
      <div className={`modal-sheet__body ${className}`.trim()}>{children}</div>
    </Sheet>
  )
}
