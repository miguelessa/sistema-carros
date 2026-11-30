import { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'



const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const push = useCallback((tipo, mensagem, duracaoMs = 3500) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    setToasts(prev => [...prev, { id, tipo, mensagem }])
    if (duracaoMs > 0) {
      setTimeout(() => dismiss(id), duracaoMs)
    }
    return id
  }, [dismiss])

  const value = useMemo(() => ({
    success: (msg, ms) => push('success', msg, ms),
    error:   (msg, ms) => push('error', msg, ms ?? 5000),
    info:    (msg, ms) => push('info', msg, ms),
    dismiss,
  }), [push, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) {

    return {
      success: () => {},
      error: () => {},
      info: () => {},
      dismiss: () => {},
    }
  }
  return ctx
}

function ToastContainer({ toasts, onDismiss }) {
  if (toasts.length === 0) return null
  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm">
      {toasts.map(t => (
        <Toast key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  )
}

const STYLE = {
  success: "bg-green-50 border-green-200 text-green-800",
  error:   "bg-red-50 border-red-200 text-red-800",
  info:    "bg-blue-50 border-blue-200 text-blue-800",
}
const ICON = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

function Toast({ toast, onDismiss }) {
  const Icon = ICON[toast.tipo] || Info
  return (
    <div
      role="status"
      className={`flex items-start gap-2 p-3 border rounded-lg shadow-lg text-sm animate-slide-up ${STYLE[toast.tipo] || STYLE.info}`}
    >
      <Icon size={16} className="flex-shrink-0 mt-0.5" />
      <p className="flex-1">{toast.mensagem}</p>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="p-0.5 opacity-60 hover:opacity-100 transition-opacity"
        aria-label="Fechar"
      >
        <X size={14} />
      </button>
    </div>
  )
}