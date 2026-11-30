import { useState, useMemo } from 'react'
import { PenLine, ListChecks, Camera, Smile, ChevronLeft, ChevronRight, CheckCircle2, Loader2, User, RotateCcw } from 'lucide-react'
import Modal from './Modal'
import SignaturePad from './SignaturePad'
import ChecklistEntrega from './ChecklistEntrega'
import PhotoUpload from './PhotoUpload'
import SatisfacaoModal from './SatisfacaoModal'
import { useToast } from '../context/ToastContext'
import * as entregasService from '../services/entregas'
import { sanitizeString } from '../utils/sanitize'
import { formatError } from '../services/_base'
import { checklistTopicos } from '../data/constants'

const STEPS = [
  { id: 'assinatura', label: 'Assinatura', icon: PenLine },
  { id: 'checklist', label: "Checklist", icon: ListChecks },
  { id: 'fotos', label: "Observações & Fotos", icon: Camera },
  { id: 'satisfacao', label: "Satisfação", icon: Smile },
]


export default function ConclusaoEntregaModal({ open, onClose, entrega, veiculo, cliente, userId, onConcluido }) {
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [enviando, setEnviando] = useState(false)
  const [requestId,setRequestId] = useState(() => crypto.randomUUID())
  const [attemptStarted,setAttemptStarted] = useState(false)

  const [assinatura, setAssinatura] = useState({ dataUrl: null, nome: null })
  const [checklist, setChecklist] = useState({})
  const [fotos, setFotos] = useState([])          
  const [observacoes, setObservacoes] = useState('')
  const [satisfacao, setSatisfacao] = useState({})

  const reset = () => {
    setStep(0)
    setAssinatura({ dataUrl: null, nome: null })
    setChecklist({})
    setFotos([])
    setObservacoes('')
    setSatisfacao({})
    setEnviando(false)
    setRequestId(crypto.randomUUID())
    setAttemptStarted(false)
  }

  const handleClose = () => {
    if (enviando) return
    reset()
    onClose?.()
  }

  const stepValid = useMemo(() => {
    if (step === 0) return !!assinatura.dataUrl && (assinatura.nome || '').trim().length >= 2
    if (step === 1) {

      return ['pdi', 'equipamentos', 'documentacao'].every(topicoId => {
        const items = checklist[topicoId] || {}
        const topic = checklistTopicos.find(t => t.id === topicoId)
        return topic.itens.every(item => items[item]?.resposta === true || items[item]?.resposta === false)
      })
    }
    if (step === 2) return fotos.length > 0 && sanitizeString(observacoes, 500).length >= 3
    if (step === 3) return ['vendedor', 'entregador', 'loja'].every(c => satisfacao[c]?.nivel)
    return false
  }, [step, assinatura, checklist, fotos, observacoes, satisfacao])

  const next = () => {
    if (!stepValid) return
    setStep(s => Math.min(STEPS.length - 1, s + 1))
  }
  const prev = () => setStep(s => Math.max(0, s - 1))

  const handleConcluir = async () => {
    if (!stepValid || !entrega?.id) return
    setEnviando(true)
    setAttemptStarted(true)
    const { data, error } = await entregasService.concluir(entrega.id, {
      requestId,
      observacoes: sanitizeString(observacoes, 500),
      fotosFiles: fotos,
      checklist,
      satisfacao,
      assinatura: assinatura.dataUrl,
      nomeAssinante: assinatura.nome,
    })
    setEnviando(false)
    if (error) {
      const friendly = formatError(error, "verifique os dados e tente novamente")
      toast.error(friendly || `Erro ao concluir: ${error.message || "verifique os dados"}`)
      return
    }
    toast.success("Entrega concluída!")
    onConcluido?.({ data })
    reset()
    onClose?.()
  }

  if (!entrega) return null

  const StepIcon = STEPS[step].icon

  return (
    <Modal open={open} onClose={handleClose} title="Concluir entrega" size="xl">
      <div className="space-y-4">
        {attemptStarted && !enviando && <p role="status" className="text-sm">Tentativa iniciada. Reenvie os mesmos dados para confirmar o resultado; feche e reabra o painel se precisar alterar os comprovantes.</p>}
        {}
        <div className="rounded-lg border border-byd-200 bg-byd-50/50 p-3 text-xs flex flex-wrap gap-3">
          <div><span className="text-slate-500">Cliente:</span> <strong>{cliente?.nome || ''}</strong></div>
          <div><span className="text-slate-500">Veículo:</span> <strong>{veiculo?.modelo || ''}</strong></div>
          <div><span className="text-slate-500">Chassi:</span> <strong className="font-mono">{veiculo?.chassi || ''}</strong></div>
        </div>

        {}
        <ol className="flex items-center gap-1">
          {STEPS.map((s, i) => {
            const Icon = s.icon
            const done = i < step
            const active = i === step
            return (
              <li key={s.id} className="flex-1 flex items-center gap-2">
                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
                  done ? "bg-emerald-500 text-white" : active ? "bg-byd-500 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                  {done ? <CheckCircle2 size={14} /> : <Icon size={12} />}
                </div>
                <span className={`text-xs hidden sm:inline ${active ? "text-slate-800 font-medium" : 'text-slate-500'}`}>
                  {s.label}
                </span>
                {i < STEPS.length - 1 && <div className={`flex-1 h-0.5 ${done ? 'bg-emerald-500' : 'bg-slate-200'}`} />}
              </li>
            )
          })}
        </ol>

        {}
        <div inert={enviando || attemptStarted ? '' : undefined} className="min-h-[280px] max-h-[60vh] overflow-y-auto pr-1">
          {step === 0 && (
            <section className="space-y-4">
              <div className="flex items-start gap-2 rounded-lg border border-byd-200 bg-byd-50/50 p-3 text-xs text-byd-900">
                <PenLine size={14} className="flex-shrink-0 mt-0.5 text-byd-600" />
                <p>
                  Solicite ao cliente que <strong>assine no campo abaixo</strong>.
                  A imagem é registrada junto ao veículo como prova de recebimento.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Nome de quem assina *
                </label>
                <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300">
                  <User size={16} className="text-slate-400" />
                  <input
                    value={assinatura.nome || ''}
                    onChange={e => setAssinatura(prev => ({ ...prev, nome: e.target.value }))}
                    maxLength={120}
                    placeholder="Nome completo"
                    className="bg-transparent border-0 outline-none text-sm w-full"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Assinatura do cliente *
                </label>
                <SignaturePad
                  value={assinatura.dataUrl}
                  onChange={(dataUrl) => setAssinatura(prev => ({ ...prev, dataUrl }))}
                />
              </div>
              {assinatura.dataUrl && (
                <button
                  type="button"
                  onClick={() => setAssinatura(prev => ({ ...prev, dataUrl: null }))}
                  className="btn-ghost text-xs"
                >
                  <RotateCcw size={12} />
                  Refazer assinatura
                </button>
              )}
            </section>
          )}
          {step === 1 && (
            <ChecklistEntrega
              cliente={cliente}
              veiculo={veiculo}
              value={checklist}
              onChange={setChecklist}
              disabled={enviando || attemptStarted}
            />
          )}
          {step === 2 && (
            <div className="space-y-4">
              <section className="card p-4">
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Observações da entrega</h3>
                <textarea
                  rows={3}
                  placeholder="Descreva ocorrências, condições adicionais, pedidos do cliente..."
                  value={observacoes}
                  onChange={e => setObservacoes(e.target.value)}
                  disabled={enviando || attemptStarted}
                  className="input text-sm resize-none"
                />
                <p className="text-xs text-slate-500 mt-1">Mínimo 3 caracteres.</p>
              </section>
              <section className="card p-4">
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Fotos da entrega</h3>
                <p className="text-xs text-slate-500 mb-3">
                  Adicione ao menos 1 foto do veículo no ato da entrega.
                </p>
                <PhotoUpload value={fotos} onChange={setFotos} maxFiles={5} maxSizeMB={5} disabled={enviando || attemptStarted} />
              </section>
            </div>
          )}
          {step === 3 && (
            <SatisfacaoModal value={satisfacao} onChange={setSatisfacao} />
          )}
        </div>

        {}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={prev}
            disabled={step === 0 || enviando}
            className="btn-secondary text-xs"
          >
            <ChevronLeft size={14} />
            Voltar
          </button>
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <StepIcon size={12} />
            {STEPS[step].label}
          </div>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={next}
              disabled={!stepValid || enviando}
              className="btn-primary text-xs"
            >
              Próximo
              <ChevronRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConcluir}
              disabled={!stepValid || enviando}
              className="btn-primary text-xs"
            >
              {enviando ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              Concluir entrega
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

