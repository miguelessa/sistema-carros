import { memo, useState, useMemo, useCallback } from 'react'
import { ScrollText, Search, Download, Filter, CheckCircle2, X, Clock, Trash2, FileSpreadsheet, AlertTriangle, RefreshCw, Database } from 'lucide-react'
import { useSistema } from '../context/SistemaContext'
import { exportarLogsCSV, JANELA_RETENCAO_MS } from '../utils/logger'
import { isAdminUser } from '../utils/roles'
import { useToast } from '../context/ToastContext'

const TIPOS = [
  { value: 'all', label: 'Todos', color: "bg-slate-100 text-slate-700 border-slate-200" },
  { value: "veículo", label: "Veículo", color: "bg-blue-100 text-blue-700 border-blue-200" },
  { value: 'agenda', label: 'Agenda', color: "bg-violet-100 text-violet-700 border-violet-200" },
  { value: 'entrega', label: 'Entrega', color: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  { value: 'solicitacao', label: "Solicitações", color: "bg-amber-100 text-amber-700 border-amber-200" },
  { value: 'sistema', label: 'Sistema', color: "bg-slate-100 text-slate-600 border-slate-200" },
]

const SOLICITACAO_STATUS = {
  pendente: { label: 'Pendente', color: "bg-amber-100 text-amber-700 border-amber-200", icon: Clock },
  aprovado: { label: 'Aprovado', color: "bg-emerald-100 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  rejeitado: { label: 'Rejeitado', color: "bg-red-100 text-red-700 border-red-200", icon: X },
}

function formatTimestamp(iso) {
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function idadeLog(iso) {
  const ms = Date.now() - new Date(iso).getTime()
  if (ms < 60 * 1000) return 'agora'
  if (ms < 60 * 60 * 1000) return `${Math.floor(ms / 60000)}min`
  if (ms < 24 * 60 * 60 * 1000) return `${Math.floor(ms / 3600000)}h`
  return `${Math.floor(ms / 86400000)}d`
}

const LogRow = memo(function LogRow({ log }) {
  const tipoInfo = TIPOS.find(t => t.value === log.tipo) || TIPOS[0]
  const temIdentificacao = log.usuarioNome || log.usuarioEmail || log.ip
  return (
    <div className="px-4 py-3 hover:bg-slate-50 transition-colors">
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
          <ScrollText size={14} className="text-slate-500" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge border text-[10px] ${tipoInfo.color}`}>{tipoInfo.label}</span>
            <span className="text-xs font-medium text-slate-700">{log.acao}</span>
            <span className="text-xs text-slate-500"> {log.recurso}</span>
            <span className="text-[11px] text-slate-400 ml-auto">{formatTimestamp(log.timestamp)}  {idadeLog(log.timestamp)}</span>
          </div>
          <p className="text-xs text-slate-600 mt-0.5 truncate">{log.detalhes || ''}</p>
        </div>
      </div>
      {temIdentificacao && (
        <div className="mt-2 ml-12 px-3 py-2 rounded-md bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-slate-500 uppercase tracking-wide text-[10px]">Usuário:</span>
            <strong className="text-slate-800 truncate">{log.usuarioNome || ''}</strong>
          </div>
          {log.usuarioEmail && (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-slate-500 uppercase tracking-wide text-[10px]">Email:</span>
              <span className="text-slate-700 font-mono truncate">{log.usuarioEmail}</span>
            </div>
          )}
          {log.ip && (
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-500 uppercase tracking-wide text-[10px]">IP:</span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-mono">{log.ip}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
})

const SolicitacaoCard = memo(function SolicitacaoCard({ s, onAprovar, onRejeitar, readOnly = false }) {
  const statusInfo = SOLICITACAO_STATUS[s.status] || SOLICITACAO_STATUS.pendente
  const StatusIcon = statusInfo.icon
  return (
    <div className="card p-4">
      <div className="flex items-start gap-3 mb-3">
        <div className={`w-9 h-9 rounded-lg border flex items-center justify-center flex-shrink-0 ${statusInfo.color}`}>
          <StatusIcon size={16} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge border text-[10px] ${statusInfo.color}`}>{statusInfo.label}</span>
            <span className="text-xs font-medium text-slate-700">{TIPOS.find(t => t.value === 'solicitacao').label}</span>
            <span className="text-[11px] text-slate-400 ml-auto">{formatTimestamp(s.criadoEm)}</span>
          </div>
          <p className="text-sm text-slate-700 mt-1"><strong>{s.solicitanteNome || s.solicitanteId?.slice(0, 8) || ''}</strong>  {s.tipo}</p>
          {s.chassi && <p className="text-xs text-slate-500 font-mono">Chassi: {s.chassi}</p>}
          {s.vendedor && <p className="text-xs text-slate-500">Vendedor: {s.vendedor}</p>}
        </div>
      </div>
      <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">{s.descricao}</p>
      {!readOnly && s.status === 'pendente' && onAprovar && onRejeitar && (
        <div className="flex justify-end gap-2 mt-3">
          <button onClick={() => onRejeitar(s.id)} className="btn-secondary text-xs">
            <X size={14} /> Rejeitar
          </button>
          <button onClick={() => onAprovar(s.id)} className="btn-primary text-xs !bg-emerald-600 hover:!bg-emerald-700">
            <CheckCircle2 size={14} /> Aprovar
          </button>
        </div>
      )}
      {s.status !== 'pendente' && (
        <p className="text-[11px] text-slate-500 mt-2 italic">
          Resolução: {s.justificativa || s.resolucao || ''}
        </p>
      )}
    </div>
  )
})

export default function PainelLogs({ readOnly = false, user } = {}) {
  const { logs, setLogs, solicitacoes, rotacionarLogs, resolveSolicitacao, ultimaRotacao } = useSistema()
  const toast = useToast()
  const isAdmin = isAdminUser(user)
  const [tab, setTab] = useState('logs')                           
  const [filterTipo, setFilterTipo] = useState('all')
  const [search, setSearch] = useState('')
  const [confirmRotacao, setConfirmRotacao] = useState(false)
  const [confirmApagar, setConfirmApagar] = useState(false)

  const logsFiltrados = useMemo(() => {
    const term = search.toLowerCase().trim()
    return logs
      .filter(l => filterTipo === 'all' || l.tipo === filterTipo)
      .filter(l => {
        if (!term) return true
        return [l.acao, l.recurso, l.usuarioNome, l.usuarioEmail, l.ip, l.detalhes, l.recursoId]
          .some(x => x?.toString().toLowerCase().includes(term))
      })
      .slice()
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
  }, [logs, filterTipo, search])

  const solicitacoesFiltradas = useMemo(() => {
    const term = search.toLowerCase().trim()
    return solicitacoes.filter(s => {
      if (!term) return true
      return [s.solicitanteNome, s.chassi, s.vendedor, s.descricao, s.tipo].some(x => x?.toLowerCase().includes(term))
    })
  }, [solicitacoes, search])

  const proximaRotacaoInfo = useMemo(() => {
    if (logs.length === 0) return null
    const oldest = logs[0]
    const idade = Date.now() - new Date(oldest.timestamp).getTime()
    if (idade >= JANELA_RETENCAO_MS) {
      return { precisaRotacionar: true, idadeLabel: idadeLog(oldest.timestamp) }
    }
    const restante = JANELA_RETENCAO_MS - idade
    const horas = Math.floor(restante / 3600000)
    const minutos = Math.floor((restante % 3600000) / 60000)
    return { precisaRotacionar: false, idadeLabel: idadeLog(oldest.timestamp), restanteLabel: `${horas}h ${minutos}min` }
  }, [logs])

  const exportarAgora = useCallback(() => {
    exportarLogsCSV(logs)
  }, [logs])


  const handleBackup = useCallback(() => {
    if (logs.length === 0) {
      toast.error("Não há logs para fazer backup.")
      return
    }
    try {

      exportarLogsCSV(logs)

      toast.success('Exporta??o CSV gerada. Guarde o arquivo em local protegido.');
    } catch (e) {
      console.error("[painel-logs] backup:", e)
      toast.error("Falha ao gerar backup. Veja o console.")
    }
  }, [logs, toast, user])



  const handleApagarPainel = useCallback(() => {
    const total = logs.length
    setLogs([])
    setConfirmApagar(false)
    toast.success(`${total} log(s) removidos do painel. Os dados seguem no banco.`)
  }, [logs.length, setLogs, toast])

  const handleRotacionar = useCallback(() => {
    rotacionarLogs()
    setConfirmRotacao(false)
  }, [rotacionarLogs])

  const handleAprovar = useCallback((id) => {
    const just = prompt("Justificativa (opcional):") || "Aprovado pelo gestor"
    resolveSolicitacao(id, 'aprovado', just)
  }, [resolveSolicitacao])

  const handleRejeitar = useCallback((id) => {
    const just = prompt("Motivo da rejeição:")
    if (!just) return
    resolveSolicitacao(id, 'rejeitado', just)
  }, [resolveSolicitacao])

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Painel de Logs</h2>
          <p className="text-sm text-slate-500 mt-1">
            {readOnly
              ? "Auditoria de alterações e solicitações dos entregadores — somente leitura."
              : "Auditoria de alterações e solicitações dos entregadores — rotação automática a cada 72h"}
          </p>
        </div>
        {!readOnly && (
          <div className="flex items-center gap-2">
            <button onClick={exportarAgora} className="btn-secondary" disabled={logs.length === 0}>
              <FileSpreadsheet size={16} /> Exportar CSV
            </button>
            {logs.length > 0 && (
              <button onClick={() => setConfirmRotacao(true)} className="btn-secondary" title="Exportar e limpar agora">
                <RefreshCw size={16} /> Rotacionar agora
              </button>
            )}
            {isAdmin && (
              <>
                <button
                  onClick={handleBackup}
                  className="btn-secondary"
                  disabled={logs.length === 0}
                  title="Baixar CSV + salvar cópia no localStorage deste navegador"
                >
                  <Database size={16} /> Backup
                </button>
                {logs.length > 0 && (
                  <button
                    onClick={() => setConfirmApagar(true)}
                    className="btn-secondary text-red-600 border-red-200 hover:bg-red-50"
                    title="Ocultar logs deste painel (dados seguem no banco e em backups)"
                  >
                    <Trash2 size={16} /> Apagar do painel
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {}
      <div className="flex bg-slate-100 rounded-lg p-1 w-fit">
        <button
          onClick={() => setTab('logs')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${tab === 'logs' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}
        >
          <ScrollText size={13} /> Logs ({logs.length})
        </button>
        <button
          onClick={() => setTab('solicitacoes')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${tab === 'solicitacoes' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}
        >
          <AlertTriangle size={13} /> Solicitações ({solicitacoes.filter(s => s.status === 'pendente').length})
        </button>
      </div>

      {proximaRotacaoInfo && tab === 'logs' && (
        <div className={`rounded-lg border p-3 flex items-start gap-2 text-xs ${proximaRotacaoInfo.precisaRotacionar ? "border-amber-300 bg-amber-50 text-amber-800" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
          <Clock size={14} className="flex-shrink-0 mt-0.5" />
          <span>
            {proximaRotacaoInfo.precisaRotacionar
              ? `O log mais antigo tem ${proximaRotacaoInfo.idadeLabel}  a rotação será feita automaticamente em instantes.`
              : `Log mais antigo: ${proximaRotacaoInfo.idadeLabel}. Próxima rotação em ${proximaRotacaoInfo.restanteLabel}.`}
          </span>
        </div>
      )}

      {tab === 'logs' && (
        <>
          {}
          <div className="card p-3 sm:p-4 flex flex-col gap-3">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
              <Search size={16} className="text-slate-400 flex-shrink-0" />
              <input
                type="text"
                placeholder="Buscar por ação, recurso, usuário..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm w-full"
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              <Filter size={14} className="text-slate-400 flex-shrink-0" />
              {TIPOS.map(t => (
                <button
                  key={t.value}
                  onClick={() => setFilterTipo(t.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-all flex-shrink-0
                            ${filterTipo === t.value
                              ? `${t.color} shadow-sm`
                              : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {logsFiltrados.length === 0 ? (
            <div className="card p-12 text-center">
              <ScrollText size={40} className="mx-auto text-slate-300 mb-3" />
              <p className="text-lg font-medium text-slate-700">Nenhum log encontrado</p>
              <p className="text-sm text-slate-500 mt-1">As alterações dos usuários aparecerão aqui.</p>
            </div>
          ) : (
            <div className="card overflow-hidden divide-y divide-slate-100">
              {logsFiltrados.map(log => <LogRow key={log.id} log={log} />)}
            </div>
          )}
        </>
      )}

      {tab === 'solicitacoes' && (
        <>
          <div className="card p-3 sm:p-4">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
              <Search size={16} className="text-slate-400 flex-shrink-0" />
              <input
                type="text"
                placeholder="Buscar por solicitante, chassi, descrição..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm w-full"
              />
            </div>
          </div>
          {solicitacoesFiltradas.length === 0 ? (
            <div className="card p-12 text-center">
              <AlertTriangle size={40} className="mx-auto text-slate-300 mb-3" />
              <p className="text-lg font-medium text-slate-700">Nenhuma solicitação</p>
              <p className="text-sm text-slate-500 mt-1">Quando um entregador enviar uma solicitação de alteração, ela aparecerá aqui.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {solicitacoesFiltradas.map(s => (
                <SolicitacaoCard
                  key={s.id}
                  s={s}
                  onAprovar={handleAprovar}
                  onRejeitar={handleRejeitar}
                  readOnly={readOnly}
                />
              ))}
            </div>
          )}
        </>
      )}

      {}
      {!readOnly && confirmRotacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 animate-fade-in" onClick={() => setConfirmRotacao(false)}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
                <RefreshCw size={20} className="text-amber-600" />
              </div>
              <div>
                <p className="font-semibold text-slate-800">Rotacionar logs agora?</p>
                <p className="text-sm text-slate-600 mt-1">
                  {logs.length} entrada(s) serão exportadas como CSV e a lista será limpa.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button onClick={() => setConfirmRotacao(false)} className="btn-secondary">Cancelar</button>
              <button onClick={handleRotacionar} className="btn-primary bg-amber-600 hover:bg-amber-700">
                <RefreshCw size={14} /> Confirmar rotação
              </button>
            </div>
          </div>
        </div>
      )}

      {}
      {!readOnly && isAdmin && confirmApagar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 animate-fade-in" onClick={() => setConfirmApagar(false)}>
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                <Trash2 size={20} className="text-red-600" />
              </div>
              <div>
                <p className="font-semibold text-slate-800">Apagar logs do painel?</p>
                <p className="text-sm text-slate-600 mt-1">
                  {logs.length} entrada(s) deixarão de aparecer aqui. Os dados <strong>continuam no banco</strong> e qualquer backup feito antes em <code className="px-1 py-0.5 rounded bg-slate-100 text-[11px]">localStorage</code> permanece disponível.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button onClick={() => setConfirmApagar(false)} className="btn-secondary">Cancelar</button>
              <button onClick={handleApagarPainel} className="btn-primary bg-red-600 hover:bg-red-700">
                <Trash2 size={14} /> Apagar do painel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
