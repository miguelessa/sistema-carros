import { useState, useCallback, memo } from 'react'
import { PenLine, CheckCircle2, User } from 'lucide-react'
import Modal from './Modal'
import SignaturePad from './SignaturePad'
import { sanitizeString } from '../utils/sanitize'





function AssinaturaModalImpl({ open, veiculo, cliente, onConfirm, onClose }) {
  const [dataUrl, setDataUrl] = useState(null)
  const [nomeCliente, setNomeCliente] = useState(cliente?.nome || '')

  const handleClose = useCallback(() => {
    setDataUrl(null)
    onClose?.()
  }, [onClose])

  const confirmar = useCallback(() => {
    if (!dataUrl || !veiculo) return
    const nome = sanitizeString(nomeCliente, 120)

    const dataHoraISO = new Date().toISOString()
    onConfirm?.({ dataUrl, nomeCliente: nome, dataHoraISO })
  }, [dataUrl, nomeCliente, onConfirm, veiculo])

  if (!veiculo) return null

  return (
    <Modal open={open} onClose={handleClose} title="Confirmar entrega com assinatura" size="lg">
      <div className="space-y-4">
        {}
        <div className="flex items-start gap-2 rounded-lg border border-byd-200 bg-byd-50/50 p-3 text-xs text-byd-900">
          <PenLine size={14} className="flex-shrink-0 mt-0.5 text-byd-600" />
          <p>
            Solicite ao cliente que <strong>assine no campo abaixo</strong>. A imagem será registrada junto com este veículo como prova de recebimento.
          </p>
        </div>

        {}
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <p className="font-semibold text-emerald-900">{veiculo.modelo}</p>
          <p className="text-emerald-800 text-xs mt-0.5">
            Placa <strong>{veiculo.placa}</strong>  Chassi{" "}
            <span className="font-mono">{veiculo.chassi}</span>
          </p>
          {cliente && (
            <p className="text-emerald-700 text-xs mt-1">
              Cliente: <strong>{cliente.nome}</strong>  {cliente.cidade} - {cliente.estado}
            </p>
          )}
        </div>

        {}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Nome de quem assina (opcional)
          </label>
          <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
            <User size={16} className="text-slate-400" />
            <input
              value={nomeCliente}
              onChange={e => setNomeCliente(e.target.value)}
              maxLength={120}
              placeholder="Nome completo"
              className="bg-transparent border-0 outline-none text-sm w-full"
            />
          </div>
        </div>

        {}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Assinatura do cliente *
          </label>
          <SignaturePad value={null} onChange={setDataUrl} />
        </div>

        {}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-200">
          <button type="button" onClick={handleClose} className="btn-secondary">
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={!dataUrl}
            className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 size={16} /> Confirmar entrega com assinatura
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default memo(AssinaturaModalImpl)