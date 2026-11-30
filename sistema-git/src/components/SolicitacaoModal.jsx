import { memo, useState, useEffect, useCallback } from 'react'
import { Send, X, AlertTriangle, CheckCircle2 } from 'lucide-react'
import Modal from './Modal'

const TIPOS = [
  { id: 'reagendar', label: "Reagendar compromisso/entrega" },
  { id: 'reverter_entrega', label: "Reverter entrega (foi marcada por engano)" },
  { id: 'corrigir_dados', label: "Corrigir dados do veículo/cliente" },
  { id: 'outro', label: "Outro problema" },
]


const SolicitacaoModal = memo(function SolicitacaoModal({ open, onClose, onSubmit, contexto = null }) {
  const [tipo, setTipo] = useState('reagendar')
  const [chassi, setChassi] = useState('')
  const [vendedor, setVendedor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [enviado, setEnviado] = useState(false)

  useEffect(() => {
    if (!open) return
    setEnviado(false)
    setDescricao('')
    if (contexto) {
      if (contexto.tipo) setTipo(contexto.tipo)
      if (contexto.chassi) setChassi(contexto.chassi)
      if (contexto.vendedor) setVendedor(contexto.vendedor)
    } else {
      setTipo('reagendar')
      setChassi('')
      setVendedor('')
    }
  }, [open, contexto])

  const submit = useCallback((e) => {
    e?.preventDefault?.()
    if (!descricao.trim() || descricao.trim().length < 10) return
    onSubmit?.({ tipo, chassi: chassi.trim().toUpperCase(), vendedor: vendedor.trim(), descricao: descricao.trim(), contexto })
    setEnviado(true)
  }, [tipo, chassi, vendedor, descricao, contexto, onSubmit])

  return (
    <Modal open={open} onClose={onClose} title="Solicitar alteração ao gestor" size="md">
      {enviado ? (
        <div className="py-6 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 flex items-center justify-center">
            <CheckCircle2 size={28} className="text-emerald-600" />
          </div>
          <p className="font-semibold text-slate-800">Solicitação enviada!</p>
          <p className="text-sm text-slate-500">O gestor/operador verá no Painel de Logs e tomará uma providência.</p>
          <button onClick={onClose} className="btn-primary mt-2">Fechar</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-800">
            <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
            <span>Esta solicitação é registrada no log do sistema. Use apenas para correções necessárias <strong> não realize a ação diretamente</strong> sem aprovação.</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Tipo da solicitação</label>
            <select value={tipo} onChange={e => setTipo(e.target.value)} className="input">
              {TIPOS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Chassi do veículo</label>
              <input
                value={chassi}
                onChange={e => setChassi(e.target.value.toUpperCase())}
                className="input font-mono"
                placeholder="9BWXX12345A100007"
                maxLength={32}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Vendedor</label>
              <input
                value={vendedor}
                onChange={e => setVendedor(e.target.value)}
                className="input"
                placeholder="Nome do responsável"
                maxLength={80}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Descrição do problema <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              value={descricao}
              onChange={e => setDescricao(e.target.value)}
              rows={4}
              className="input resize-none"
              placeholder="Ex: Marquei a entrega errada, preciso reverter para status Pronto."
              maxLength={500}
            />
            <p className="text-xs text-slate-400 mt-1 flex items-center justify-between">
              <span>Mínimo 10 caracteres</span>
              <span>{descricao.length}/500</span>
            </p>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={descricao.trim().length < 10} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              <Send size={16} /> Enviar solicitação
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
})

export default SolicitacaoModal
