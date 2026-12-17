import { createPortal } from 'react-dom'
import type { ToastMessage } from '../types'

export function ToastStack({ toasts }: { toasts: ToastMessage[] }) {
  if (toasts.length === 0) return null
  return createPortal(
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="price-toast">
          <div className="price-toast__label">{t.label}</div>
          <div className="price-toast__text">{t.text}</div>
        </div>
      ))}
    </div>,
    document.body,
  )
}
