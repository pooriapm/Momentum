import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ModalShell } from './ModalShell'
import { useModalDismiss } from './use-modal-dismiss'

// Focus trapping, Escape, the scrim and the drag gesture belong to Glisse's Sheet and the browser's
// modal <dialog>. These tests cover what ModalShell adds: mounted means open, and the caller's
// onClose runs only after a requested close has finished (the dialog's close event).

function Fixture({ onClosed = () => undefined }: { onClosed?: () => void }) {
  const [open, setOpen] = useState(false)
  const close = () => { setOpen(false); onClosed() }
  const { modalRef, onClose } = useModalDismiss(close)
  return <>
    <button onClick={() => setOpen(true)} type="button">Open dialog</button>
    {open ? (
      <ModalShell labelId="dialog-title" onClose={close} ref={modalRef}>
        <h2 id="dialog-title">Accessible dialog</h2>
        <button type="button">First action</button>
        <button onClick={onClose} type="button">Last action</button>
      </ModalShell>
    ) : null}
  </>
}

function sheet() {
  return document.querySelector<HTMLDialogElement>('dialog.lg-sheet')
}

describe('ModalShell interaction contract', () => {
  it('opens a modal sheet named by its heading', () => {
    render(<Fixture />)
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }))
    const dialog = sheet()
    expect(dialog).toBeInstanceOf(HTMLDialogElement)
    expect(dialog).toHaveAttribute('aria-labelledby', 'dialog-title')
    expect(screen.getByRole('button', { name: 'Last action' })).toBeInTheDocument()
  })

  it('keeps the sheet mounted until a requested close has finished', () => {
    const onClosed = vi.fn()
    render(<Fixture onClosed={onClosed} />)
    fireEvent.click(screen.getByText('Open dialog'))
    fireEvent.click(screen.getByText('Last action'))
    expect(onClosed).not.toHaveBeenCalled()
    act(() => {
      const dialog = sheet()
      if (dialog?.open) dialog.close()
      else dialog?.dispatchEvent(new Event('close'))
    })
    expect(onClosed).toHaveBeenCalledTimes(1)
    expect(sheet()).toBeNull()
  })

  it('ignores a dialog close nobody asked for', () => {
    const onClosed = vi.fn()
    render(<Fixture onClosed={onClosed} />)
    fireEvent.click(screen.getByText('Open dialog'))
    act(() => { sheet()?.dispatchEvent(new Event('close')) })
    expect(onClosed).not.toHaveBeenCalled()
    expect(sheet()).not.toBeNull()
  })

  it('does not close from a click inside the sheet', () => {
    const onClosed = vi.fn()
    render(<Fixture onClosed={onClosed} />)
    fireEvent.click(screen.getByText('Open dialog'))
    fireEvent.click(screen.getByText('First action'))
    expect(onClosed).not.toHaveBeenCalled()
    expect(sheet()).not.toBeNull()
  })
})
