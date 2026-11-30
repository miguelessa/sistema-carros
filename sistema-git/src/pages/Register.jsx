import { useState, useCallback } from 'react'
import { Mail, ChevronRight, AlertCircle, ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { sanitizeString } from '../utils/sanitize'

export default function Register({ onSwitchToLogin }) {
  const { sendOtp } = useAuth()
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleSend = useCallback(async (e) => {
    e.preventDefault()
    setError(null)
    const cleanEmail = sanitizeString(email, 120).toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError("Informe um email válido.")
      return
    }
    setLoading(true)
    const { error: sendError } = await sendOtp(cleanEmail)
    setLoading(false)
    if (sendError) {
      setError(sendError.message || "Não foi possível enviar o email.")
      return
    }
    setStep('sent')
  }, [email, sendOtp])

  return (
    <div className="auth-screen min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md animate-slide-up">
        <div className="text-center mb-6">
          <div className="inline-flex w-16 h-16 rounded-2xl bg-byd-600 text-white items-center justify-center font-semibold text-xl shadow-sm mb-3">
            GF
          </div>
          <h1 className="text-2xl font-semibold text-slate-800">Criar conta</h1>
          <p className="text-slate-500 text-sm mt-1">
            {step === 'email' ? "Insira seu email para criar a conta" : "Confira seu email e confirme"}
          </p>
        </div>

        <div className="auth-card bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-6">
            {error && (
              <div className="mb-4 flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={handleSend} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">Email</label>
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
                    <Mail size={16} className="text-slate-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      autoFocus
                      placeholder="voce@empresa.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      className="bg-transparent border-0 outline-none text-sm w-full"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full justify-center py-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? 'Enviando' : <>Enviar código <ChevronRight size={16} /></>}
                </button>
                <p className="text-xs text-slate-400 text-center">
                  Você receberá um código de 6 dígitos e um link mágico no seu email.
                </p>

                <p className="text-xs text-slate-400 text-center mt-2">
                  Já tem conta?{" "}
                  <button
                    type="button"
                    onClick={() => onSwitchToLogin?.()}
                    className="text-byd-600 hover:underline"
                  >
                    Entrar
                  </button>
                </p>
              </form>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setStep('email')}
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 transition-colors"
                >
                  <ArrowLeft size={14} /> Voltar
                </button>

                <p className="text-sm text-slate-600">
                  Enviamos um email para <strong>{email}</strong>. Abra o email, insira o código de 6 dígitos ou clique no link mágico para confirmar.
                </p>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-slate-500 text-xs mt-4">
           Sistema de gestão de veículos
        </p>
      </div>
    </div>
  )
}
