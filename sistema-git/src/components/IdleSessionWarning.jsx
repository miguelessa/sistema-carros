import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

export default function IdleSessionWarning({ onContinue }) {
  const buttonRef = useRef(null)
  const panelRef = useRef(null)
  useEffect(() => {
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    buttonRef.current?.focus()
    const handleKey = event => {
      if (event.key === 'Tab') { event.preventDefault(); buttonRef.current?.focus() }
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation() }
    }
    const keepFocus = event => {
      if (!panelRef.current?.contains(event.target)) buttonRef.current?.focus()
    }
    document.addEventListener('keydown', handleKey, true)
    document.addEventListener('focusin', keepFocus)
    return () => {
      document.removeEventListener('keydown', handleKey, true)
      document.removeEventListener('focusin', keepFocus)
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus?.()
    }
  }, [])
  return createPortal(<div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/50 p-4">
    <section ref={panelRef} className="card w-full max-w-md p-6 shadow-lg" role="alertdialog" aria-modal="true" aria-labelledby="idle-warning-title" aria-describedby="idle-warning-message">
      <h2 id="idle-warning-title" className="text-lg font-semibold text-slate-800">Deseja continuar conectado?</h2>
      <p id="idle-warning-message" className="text-sm text-slate-600 mt-3">Sua sessão será encerrada por inatividade. Clique em OK para continuar usando o sistema.</p>
      <div className="flex justify-end mt-6"><button ref={buttonRef} className="btn-primary min-w-24" onClick={onContinue}>OK</button></div>
    </section>
  </div>, document.body)
}
