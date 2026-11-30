import { memo, useState, useMemo, useCallback, useEffect } from 'react'
import { CheckCircle2, Search, Car, Users, UserSquare2, ChevronDown, ChevronRight, Calendar, Truck, AlertCircle, MessageSquarePlus, PenLine, X, Loader2, Download, FileText } from 'lucide-react'
import SolicitacaoModal from '../components/SolicitacaoModal'
import Modal from '../components/Modal'
import { useSistema } from '../context/SistemaContext'
import { useToast } from '../context/ToastContext'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import * as entregasService from '../services/entregas'
import { toCamel } from '../services/_base'
import { exportToCSV } from '../utils/csv'
import { isSupervisorUser } from '../utils/roles'
import { deliveryTime, compareDeliveryTime } from '../utils/deliveryOrder'




export default function Entregues({ user, onVerDetalhes }) {
  const isSupervisor = isSupervisorUser(user)
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [order, setOrder] = useState('recentes')
  const [collapsed, setCollapsed] = useState({})
  const [modalSolicitacao, setModalSolicitacao] = useState(null)                      
  const [assinaturaPreview, setAssinaturaPreview] = useState(null)                                                            
  const { addSolicitacao } = useSistema()
  const toast = useToast()

  const carregar = useCallback(async () => {
    setLoading(true)
    const [vRes, cRes, eRes] = await Promise.all([
      veiculosService.listar({ status: 'Entregue', pageSize: 500, orderBy: 'data_entrega', ascending: order === 'antigos' }),
      clientesService.listar({ pageSize: 500 }),
      entregasService.listar({ status: 'Entregue', pageSize: 500, orderBy: 'concluida_em', ascending: order === 'antigos' }),
    ])
    if (vRes.error) {
      toast.error("Falha ao carregar veículos.")
      console.error("[entregues] veiculos:", vRes.error)
    } else {
      setVeiculos((vRes.data || []).map(toCamel))
    }
    if (cRes.error) console.error("[entregues] clientes:", cRes.error)
    else setClientes((cRes.data || []).map(r => ({ ...r, cpf: r.cpfCnpj || r.cpf })))
    if (eRes.error) console.error("[entregues] entregas:", eRes.error)
    else setEntregas((eRes.data || []).map(toCamel))
    setLoading(false)
  }, [toast, order])

  useEffect(() => {
    carregar()
  }, [carregar])

  const entregues = useMemo(() => {
    const term = search.toLowerCase().trim()
    return veiculos
      .filter(v => v.status === 'Entregue')
      .filter(v => {
        if (!term) return true
        const c = clientes.find(c => c.id === v.clienteId)
        return [v.modelo, v.cor, v.placa, v.chassi, c?.nome].some(x => x?.toLowerCase().includes(term))
      })
  }, [veiculos, clientes, search])

  const entregaByVeiculo = useMemo(() => {
    const m = new Map()
    for (const e of entregas) {
      const previous = m.get(e.veiculoId)
      const time = Date.parse(e.concluidaEm || e.saida || e.createdAt) || 0
      const previousTime = previous ? Date.parse(previous.concluidaEm || previous.saida || previous.createdAt) || 0 : -1
      if (time > previousTime) m.set(e.veiculoId, e)
    }
    return m
  }, [entregas])

  const grupos = useMemo(() => {
    const map = new Map()
    for (const v of entregues) {
      const c = clientes.find(c => c.id === v.clienteId)
      const key = c?.id ?? 'sem-cliente'
      if (!map.has(key)) {
        map.set(key, { key, cliente: c, items: [] })
      }
      map.get(key).items.push(v)
    }
    for (const group of map.values()) {
      group.items.sort((a, b) => compareDeliveryTime(deliveryTime(a, entregaByVeiculo.get(a.id)), deliveryTime(b, entregaByVeiculo.get(b.id)), order) || a.id.localeCompare(b.id))
      group.time = deliveryTime(group.items[0], entregaByVeiculo.get(group.items[0].id))
    }
    return Array.from(map.values()).sort((a, b) =>
      compareDeliveryTime(a.time, b.time, order) || a.key.localeCompare(b.key)
    )
  }, [entregues, clientes, entregaByVeiculo, order])

  const toggleGroup = useCallback((key) => {
    setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const onEnviarSolicitacao = useCallback((payload) => {
    addSolicitacao(payload)
  }, [addSolicitacao])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando entregas</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Entregues</h2>
          <p className="text-sm text-slate-500 mt-1">
            {entregues.length} veículo(s) já entregue(s){isSupervisor ? "  visão do supervisor" : "  somente leitura"}
          </p>
        </div>
        {!isSupervisor && (
          <button
            onClick={() => setModalSolicitacao({ tipo: 'reverter_entrega' })}
            className="btn-secondary"
            title="Enviar uma solicitação de alteração ao gestor"
          >
            <MessageSquarePlus size={16} /> Solicitar alteração
          </button>
        )}
      </div>

      <div className="card p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="flex flex-1 items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por veículo, placa, chassi ou cliente..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600 shrink-0">
          Ordenar por
          <select className="input w-auto" value={order} onChange={e => setOrder(e.target.value)}>
            <option value="recentes">Mais recentes primeiro</option>
            <option value="antigos">Mais antigos primeiro</option>
          </select>
        </label>
      </div>

      {grupos.length === 0 ? (
        <div className="card p-12 text-center">
          <CheckCircle2 size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-lg font-medium text-slate-700">Nenhum veículo entregue ainda</p>
          <p className="text-sm text-slate-500 mt-1">Quando um veículo for marcado como entregue, ele aparecerá aqui.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {grupos.map(g => {
            const isCollapsed = collapsed[g.key]
            return (
              <div key={g.key} className="card overflow-hidden">
                <button
                  onClick={() => toggleGroup(g.key)}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors"
                >
                  {isCollapsed ? <ChevronRight size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
                    <Users size={16} className="text-emerald-600" />
                  </div>
                  <div className="flex-1 text-left min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{g.cliente?.nome || "Sem cliente"}</p>
                    {g.cliente && (
                      <p className="text-xs text-slate-500 truncate">{g.cliente.email || "sem e-mail"}{g.cliente.estado ? `  ${g.cliente.estado}` : ''}</p>
                    )}
                  </div>
                  <span className="badge bg-emerald-100 text-emerald-700 border border-emerald-200 flex-shrink-0">
                    {g.items.length} 
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="divide-y divide-slate-100">
                    {g.items.map(v => {
                      const e = entregaByVeiculo.get(v.id)
                      return (
                        <div key={v.id} className="px-4 py-3 flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
                            <Car size={16} className="text-emerald-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-slate-800">{v.modelo}</p>
                              <span className="badge bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px]">Entregue</span>
                            </div>
                            <p className="text-xs text-slate-500 truncate">
                              {v.placa}  {v.cor}  {v.ano}  <span className="font-mono">{v.chassi}</span>
                            </p>
                            <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                              {v.dataEntrega && (
                                <span className="flex items-center gap-1"><Calendar size={10} /> Entrega: {new Date(v.dataEntrega + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                              )}
                              {e?.motorista && (
                                <span className="flex items-center gap-1"><UserSquare2 size={10} /> {e.motorista}</span>
                              )}
                              {e?.saida && (
                                <span className="flex items-center gap-1"><Truck size={10} /> {e.saida.replace('T', " ").slice(0, 16)}</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {onVerDetalhes && e?.id && (
                              <button
                                onClick={() => onVerDetalhes(e.id)}
                                className="btn-secondary text-xs"
                                title="Ver detalhes da entrega (somente leitura)"
                              >
                                <FileText size={14} /> Ver detalhes
                              </button>
                            )}
                            {v.assinatura && (
                              <button
                                onClick={() => setAssinaturaPreview(v)}
                                className="block"
                                title="Ver assinatura do cliente"
                                aria-label="Ver assinatura do cliente"
                              >
                                <img
                                  src={v.assinatura}
                                  alt={`Assinatura de ${v.nomeAssinante || 'cliente'}`}
                                  className="h-10 w-20 object-contain border border-slate-200 rounded signature-surface bg-white hover:border-byd-300 transition-colors"
                                />
                              </button>
                            )}
                            {!isSupervisor && (
                              <button
                                onClick={() => setModalSolicitacao({ tipo: 'reverter_entrega', chassi: v.chassi, vendedor: v.vendedor })}
                                className="p-1.5 rounded text-slate-400 hover:bg-amber-50 hover:text-amber-600 transition-colors"
                                title="Solicitar reversão ao gestor"
                                aria-label="Solicitar alteração"
                              >
                                <AlertCircle size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {!isSupervisor && (
      <SolicitacaoModal
        open={!!modalSolicitacao}
        onClose={() => setModalSolicitacao(null)}
        onSubmit={(payload) => {
          onEnviarSolicitacao(payload)
          setModalSolicitacao(null)
        }}
        contexto={modalSolicitacao}
      />
      )}

      <Modal
        open={!!assinaturaPreview}
        onClose={() => setAssinaturaPreview(null)}
        title="Assinatura do cliente"
        size="md"
      >
        {assinaturaPreview && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 signature-surface bg-white p-4 flex items-center justify-center">
              <img
                src={assinaturaPreview.assinatura}
                alt={`Assinatura de ${assinaturaPreview.nomeAssinante || 'cliente'}`}
                className="max-h-[60vh] max-w-full object-contain"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="rounded-md bg-slate-50 px-3 py-2">
                <p className="text-slate-500">Veículo</p>
                <p className="font-medium text-slate-800">{assinaturaPreview.modelo}</p>
                <p className="text-slate-600">{assinaturaPreview.placa}  <span className="font-mono">{assinaturaPreview.chassi}</span></p>
              </div>
              <div className="rounded-md bg-slate-50 px-3 py-2">
                <p className="text-slate-500">Assinante</p>
                <p className="font-medium text-slate-800">{assinaturaPreview.nomeAssinante || ''}</p>
                {assinaturaPreview.assinadoEm && (
                  <p className="text-slate-600">
                    {new Date(assinaturaPreview.assinadoEm).toLocaleString('pt-BR')}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button onClick={() => setAssinaturaPreview(null)} className="btn-secondary">
                <X size={14} /> Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
