import { memo, useCallback, useEffect } from 'react'
import { X } from 'lucide-react'

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
}

function ModalImpl({ open, onClose, title, children, size = 'md' }) {
  const handleEsc = useCallback((e) => {
    if (e.key === 'Escape') onClose?.()
  }, [onClose])

  useEffect(() => {
    if (!open) return
    document.addEventListener('keydown', handleEsc)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleEsc)
      document.body.style.overflow = ''
    }
  }, [open, handleEsc])

  const handleOverlayClick = useCallback(() => {
    onClose?.()
  }, [onClose])

  if (!open) return null

  const sizeClasses = SIZE_CLASSES[size]

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      {}
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
        onClick={handleOverlayClick}
        aria-hidden
      />
      {}
      <div
        className={`relative bg-white w-full ${sizeClasses} sm:rounded-2xl rounded-t-2xl shadow-2xl
                    max-h-[100dvh] sm:max-h-[90vh] flex flex-col animate-slide-up`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 flex-shrink-0">
          <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700\\\\\\\\\\\\\\\\n                       transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-byd-300"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto p-5 flex-1">
          {children}
        </div>
      </div>
    </div>
  )
}

export default memo(ModalImpl)
