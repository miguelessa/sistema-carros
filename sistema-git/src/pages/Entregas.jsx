import { memo, useState, useMemo, useCallback, useEffect } from 'react'
import { Plus, Pencil, Trash2, Search, Filter, Truck, MapPin, User as UserIcon, Calendar, ChevronRight, Package, Clock, CheckCircle2, XCircle, Play, Download, Loader2 } from 'lucide-react'
import Modal from '../components/Modal'
import { StatusBadge, formatDate, formatDateTime } from '../components/ui'
import { statusEntrega } from '../data/constants'
import { exportToCSV } from '../utils/csv'
import { sanitizeForm } from '../utils/sanitize'
import { useToast } from '../context/ToastContext'
import * as entregasService from '../services/entregas'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import { toCamel } from '../services/_base'

const STATUS_ICONS = {
  'Pendente': Clock,
  "Em preparação": Package,
  'Em rota': Truck,
  'Entregue': CheckCircle2,
  'Atrasado': XCircle,
  'Cancelado': XCircle,
}

const emptyForm = { veiculoId: '', clienteId: '', origem: "Centro de Distribuição São Paulo", destino: '', motorista: "A definir", placa: '-', status: 'Pendente', previsao: '', saida: '', distancia: '', progresso: 0 }

export default function Entregas() {
  const toast = useToast()
  const [entregas, setEntregas] = useState([])
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('kanban')                      
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [confirmDelete, setConfirmDelete] = useState(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    const [eRes, vRes, cRes] = await Promise.all([
      entregasService.listar({ pageSize: 500 }),
      veiculosService.listar({ pageSize: 500 }),
      clientesService.listar({ pageSize: 500 }),
    ])
    if (eRes.error) {
      toast.error("Falha ao carregar entregas.")
      console.error("[entregas] listar:", eRes.error)
    } else {

      setEntregas((eRes.data || []).map(toCamel))
    }
    if (vRes.error) {
      console.error("[entregas] veiculos listar:", vRes.error)
    } else {
      setVeiculos((vRes.data || []).map(toCamel))
    }
    if (cRes.error) {
      console.error("[entregas] clientes listar:", cRes.error)
    } else {

      setClientes((cRes.data || []).map(r => ({ ...r, cpf: r.cpfCnpj || r.cpf })))
    }
    setLoading(false)
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim()
    return entregas.filter(e => {
      const v = veiculos.find(x => x.id === e.veiculoId)
      const c = clientes.find(x => x.id === e.clienteId)
      const haystack = `${e.destino} ${e.motorista} ${v?.modelo} ${c?.nome}`.toLowerCase()
      const matchSearch = !term || haystack.includes(term)
      const matchStatus = filterStatus === 'all' || e.status === filterStatus
      return matchSearch && matchStatus
    })
  }, [entregas, search, filterStatus, veiculos, clientes])

  const grouped = useMemo(() => {
    const cols = ['Pendente', "Em preparação", "Em rota", 'Entregue', 'Atrasado']
    const result = {}
    cols.forEach(c => { result[c] = filtered.filter(e => e.status === c) })
    return result
  }, [filtered])

  const openCreate = useCallback(() => { setEditing(null); setForm(emptyForm); setModalOpen(true) }, [])
  const openEdit = useCallback((e) => {
    setEditing(e.id)
    setForm({
      veiculoId: e.veiculoId || '',
      clienteId: e.clienteId || '',
      origem: e.origem || "Centro de Distribuição São Paulo",
      destino: e.destino || '',
      motorista: e.motorista || "A definir",
      placa: e.placa || '-',
      status: e.status || 'Pendente',
      previsao: e.previsao || '',
      saida: e.saida || '',
      distancia: e.distancia?.toString() || '',
      progresso: e.progresso?.toString() || '0',
    })
    setModalOpen(true)
  }, [])
  const save = useCallback(async (e) => {
    e.preventDefault()

    const safe = sanitizeForm(form, 250)
    const payload = {
      ...safe,
      veiculoId: form.veiculoId || null,
      clienteId: form.clienteId || null,
      distancia: Number(form.distancia) || 0,
      progresso: Number(form.progresso) || 0,
    }
    if (editing) {
      const { data, error } = await entregasService.atualizar(editing, payload)
      if (error) {
        toast.error("Falha ao atualizar entrega.")
        return
      }
      if (data) {
        setEntregas(prev => prev.map(x => x.id === editing ? toCamel(data) : x))
      }
      toast.success("Entrega atualizada.")
    } else {
      const { data, error } = await entregasService.criar(payload)
      if (error) {
        toast.error("Falha ao criar entrega.")
        return
      }
      if (data) {
        setEntregas(prev => [...prev, toCamel(data)])
      }
      toast.success("Entrega criada.")
    }
    setModalOpen(false)
  }, [editing, form, toast])
  const remove = useCallback(async (id) => {
    setConfirmDelete(null)
    const { error } = await entregasService.excluir(id)
    if (error) {
      toast.error("Falha ao excluir entrega.")
      return
    }
    setEntregas(prev => prev.filter(e => e.id !== id))
    toast.success("Entrega excluída.")
  }, [toast])

  const handleExport = useCallback(() => {
    const columns = [
      { key: "veículo", label: "Veículo" },
      { key: 'cliente', label: 'Cliente' },
      { key: 'origem', label: 'Origem' },
      { key: 'destino', label: 'Destino' },
      { key: 'distancia', label: "Distância (km)" },
      { key: 'motorista', label: 'Motorista' },
      { key: 'placa', label: 'Placa' },
      { key: 'saida', label: "Saída" },
      { key: 'previsao', label: "Previsão" },
      { key: 'status', label: 'Status' },
      { key: 'progresso', label: "Progresso (%)" },
    ]
    const rows = filtered.map(e => ({
      ...e,
      veiculo: veiculos.find(v => v.id === e.veiculoId)?.modelo || '',
      cliente: clientes.find(c => c.id === e.clienteId)?.nome || '',
    }))
    exportToCSV('entregas_byd', columns, rows)
  }, [filtered, veiculos, clientes])
  const updateStatus = useCallback(async (id, newStatus) => {
    const { data, error } = await entregasService.atualizarStatus(id, newStatus)
    if (error) {
      toast.error("Falha ao atualizar status.")
      return
    }
    if (data) {
      setEntregas(prev => prev.map(e => e.id === id ? toCamel(data) : e))
    }
  }, [toast])

  const cardEdit = useCallback((e) => openEdit(e), [openEdit])
  const cardUpdateStatus = useCallback((id, status) => updateStatus(id, status), [updateStatus])

  const DeliveryCard = memo(function DeliveryCard({ e, compact = false, onEdit, onUpdateStatus }) {
    const v = veiculos.find(x => x.id === e.veiculoId)
    const c = clientes.find(x => x.id === e.clienteId)
    return (
      <div className="bg-white rounded-lg border border-slate-200 p-3 hover:shadow-md transition-all group">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-800 truncate">{v?.modelo || "Veículo"}</p>
            <p className="text-xs text-slate-500 truncate">{c?.nome || ''}</p>
          </div>
          <button onClick={() => onEdit(e)} className="p-1.5 rounded text-slate-400 hover:bg-slate-100 hover:text-byd-500 opacity-0 group-hover:opacity-100 transition-all" aria-label="Editar">
            <Pencil size={13} />
          </button>
        </div>
        <div className="space-y-1.5 text-xs text-slate-600">
          <p className="flex items-start gap-1.5">
            <MapPin size={12} className="text-slate-400 flex-shrink-0 mt-0.5" />
            <span className="truncate">{e.destino}</span>
          </p>
          {!compact && (
            <p className="flex items-center gap-1.5">
              <UserIcon size={12} className="text-slate-400 flex-shrink-0" />
              <span className="truncate">{e.motorista}</span>
            </p>
          )}
          <p className="flex items-center gap-1.5">
            <Calendar size={12} className="text-slate-400 flex-shrink-0" />
            <span>Prev: {formatDate(e.previsao)}</span>
          </p>
        </div>
        {e.status === "Em rota" && (
          <div className="mt-2.5">
            <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
              <span>Progresso</span>
              <span className="font-medium text-slate-700">{e.progresso}%</span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-byd-400 to-byd-500 rounded-full transition-all" style={{ width: `${e.progresso}%` }} />
            </div>
          </div>
        )}
        {e.status === "Em rota" && !compact && (
          <button
            onClick={() => onUpdateStatus(e.id, 'Entregue')}
            className="mt-2.5 w-full text-xs bg-emerald-50 text-emerald-700 hover:bg-emerald-100 py-1.5 rounded-md font-medium transition-colors"
          >
            <CheckCircle2 size={12} className="inline -mt-0.5 mr-1" /> Marcar como entregue
          </button>
        )}
        {e.status === 'Pendente' && !compact && (
          <button
            onClick={() => onUpdateStatus(e.id, "Em preparação")}
            className="mt-2.5 w-full text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 py-1.5 rounded-md font-medium transition-colors"
          >
            <Play size={12} className="inline -mt-0.5 mr-1" /> Iniciar preparação
          </button>
        )}
      </div>
    )
  })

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
          <h2 className="text-2xl font-bold text-slate-800">Controle de Entregas</h2>
          <p className="text-sm text-slate-500 mt-1">{filtered.length} entrega(s) ativa(s)</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="btn-secondary" title="Exportar lista filtrada como CSV">
            <Download size={16} /> <span className="hidden sm:inline">Exportar CSV</span>
          </button>
          <div className="flex bg-slate-100 rounded-lg p-1">
            <button
              onClick={() => setView('kanban')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${view === 'kanban' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}
            >
              Kanban
            </button>
            <button
              onClick={() => setView('lista')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${view === 'lista' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}
            >
              Lista
            </button>
          </div>
          <button onClick={openCreate} className="btn-primary">
            <Plus size={18} /> <span className="hidden sm:inline">Nova Entrega</span><span className="sm:hidden">Nova</span>
          </button>
        </div>
      </div>

      <div className="card p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex-1 min-w-0">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por veículo, cliente, destino..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg sm:w-48">
          <Filter size={16} className="text-slate-400 flex-shrink-0" />
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="bg-transparent border-0 outline-none text-sm w-full cursor-pointer">
            <option value="all">Todos os status</option>
            {statusEntrega.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {}
      {view === 'kanban' && (
        <>
          {}
          <div className="hidden xl:grid grid-cols-5 gap-3">
            {Object.entries(grouped).map(([status, items]) => {
              const Icon = STATUS_ICONS[status] || Package
              return (
                <div key={status} className="flex flex-col">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <div className="flex items-center gap-1.5">
                      <Icon size={14} className="text-slate-500" />
                      <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">{status}</h3>
                    </div>
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full">{items.length}</span>
                  </div>
                  <div className="space-y-2 flex-1 min-h-[200px] bg-slate-50/50 rounded-lg p-2 border border-dashed border-slate-200">
                    {items.map(e => <DeliveryCard key={e.id} e={e} onEdit={cardEdit} onUpdateStatus={cardUpdateStatus} />)}
                    {items.length === 0 && (
                      <p className="text-xs text-slate-400 text-center py-6">Nenhuma entrega</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {}
          <div className="hidden md:grid xl:hidden grid-cols-2 gap-3">
            {Object.entries(grouped).map(([status, items]) => {
              const Icon = STATUS_ICONS[status] || Package
              return (
                <div key={status} className="flex flex-col">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <div className="flex items-center gap-1.5">
                      <Icon size={14} className="text-slate-500" />
                      <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">{status}</h3>
                    </div>
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full">{items.length}</span>
                  </div>
                  <div className="space-y-2 flex-1 min-h-[120px] bg-slate-50/50 rounded-lg p-2 border border-dashed border-slate-200">
                    {items.map(e => <DeliveryCard key={e.id} e={e} onEdit={cardEdit} onUpdateStatus={cardUpdateStatus} />)}
                    {items.length === 0 && <p className="text-xs text-slate-400 text-center py-4">Nenhuma entrega</p>}
                  </div>
                </div>
              )
            })}
          </div>
          {}
          <div className="md:hidden space-y-4">
            {Object.entries(grouped).map(([status, items]) => {
              if (items.length === 0) return null
              const Icon = STATUS_ICONS[status] || Package
              return (
                <div key={status}>
                  <div className="flex items-center gap-2 mb-2 px-1">
                    <Icon size={14} className="text-slate-500" />
                    <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">{status}</h3>
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full">{items.length}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map(e => <DeliveryCard key={e.id} e={e} compact onEdit={cardEdit} onUpdateStatus={cardUpdateStatus} />)}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {}
      {view === 'lista' && (
        <>
          <div className="hidden md:block card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="table-header">Veículo / Cliente</th>
                    <th className="table-header">Rota</th>
                    <th className="table-header">Motorista</th>
                    <th className="table-header">Previsão</th>
                    <th className="table-header">Status</th>
                    <th className="table-header text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map(e => {
                    const v = veiculos.find(x => x.id === e.veiculoId)
                    const c = clientes.find(x => x.id === e.clienteId)
                    return (
                      <tr key={e.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="table-cell">
                          <p className="font-medium text-slate-800">{v?.modelo || ''}</p>
                          <p className="text-xs text-slate-500">{c?.nome || ''}</p>
                        </td>
                        <td className="table-cell">
                          <p className="text-sm text-slate-700 flex items-center gap-1.5">
                            <span className="text-slate-500">{e.origem.split(" ").slice(0, 2).join(" ")}</span>
                            <ChevronRight size={12} className="text-slate-400" />
                            <span>{e.destino}</span>
                          </p>
                          <p className="text-xs text-slate-500">{e.distancia} km</p>
                        </td>
                        <td className="table-cell">
                          <p className="text-slate-700">{e.motorista}</p>
                          <p className="text-xs text-slate-500">{e.placa}</p>
                        </td>
                        <td className="table-cell text-slate-600">{formatDate(e.previsao)}</td>
                        <td className="table-cell"><StatusBadge status={e.status} /></td>
                        <td className="table-cell text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => openEdit(e)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-byd-500 transition-colors" aria-label="Editar">
                              <Pencil size={16} />
                            </button>
                            <button onClick={() => setConfirmDelete(e)} className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-500 transition-colors" aria-label="Excluir">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {filtered.length === 0 && (
                    <tr><td colSpan={6} className="text-center py-12 text-slate-400">Nenhuma entrega encontrada.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filtered.map(e => {
              const v = veiculos.find(x => x.id === e.veiculoId)
              const c = clientes.find(x => x.id === e.clienteId)
              return (
                <div key={e.id} className="card p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <p className="font-semibold text-slate-800">{v?.modelo}</p>
                      <p className="text-xs text-slate-500">{c?.nome}</p>
                    </div>
                    <StatusBadge status={e.status} />
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600 pt-3 border-t border-slate-100">
                    <p className="flex items-start gap-1.5"><MapPin size={12} className="text-slate-400 flex-shrink-0 mt-0.5" /> {e.destino}</p>
                    <p className="flex items-center gap-1.5"><UserIcon size={12} className="text-slate-400" /> {e.motorista}</p>
                    <p className="flex items-center gap-1.5"><Calendar size={12} className="text-slate-400" /> Prev: {formatDate(e.previsao)}</p>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => openEdit(e)} className="btn-secondary flex-1"><Pencil size={14} /> Editar</button>
                    <button onClick={() => setConfirmDelete(e)} className="btn-secondary text-red-600 hover:bg-red-50"><Trash2 size={14} /></button>
                  </div>
                </div>
              )
            })}
            {filtered.length === 0 && <div className="card p-8 text-center text-slate-400">Nenhuma entrega encontrada.</div>}
          </div>
        </>
      )}

      {}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Editar Entrega" : "Nova Entrega"} size="lg">
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Veículo *</label>
              <select required value={form.veiculoId} onChange={e => setForm({ ...form, veiculoId: e.target.value })} className="input">
                <option value="">Selecione</option>
                {veiculos.map(v => <option key={v.id} value={v.id}>{v.modelo}  {v.cor}  {v.ano}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cliente *</label>
              <select required value={form.clienteId} onChange={e => setForm({ ...form, clienteId: e.target.value })} className="input">
                <option value="">Selecione</option>
                {clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Origem</label>
              <input value={form.origem} onChange={e => setForm({ ...form, origem: e.target.value })} className="input" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Destino *</label>
              <input required value={form.destino} onChange={e => setForm({ ...form, destino: e.target.value })} className="input" placeholder="Cidade, Estado" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Motorista</label>
              <input value={form.motorista} onChange={e => setForm({ ...form, motorista: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Placa</label>
              <input value={form.placa} onChange={e => setForm({ ...form, placa: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Previsão *</label>
              <input type="date" required value={form.previsao} onChange={e => setForm({ ...form, previsao: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Distância (km)</label>
              <input type="number" min="0" value={form.distancia} onChange={e => setForm({ ...form, distancia: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Saída</label>
              <input value={form.saida} onChange={e => setForm({ ...form, saida: e.target.value })} className="input" placeholder="2026-07-27 08:30" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Progresso (%)</label>
              <input type="number" min="0" max="100" value={form.progresso} onChange={e => setForm({ ...form, progresso: e.target.value })} className="input" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="input">
                {statusEntrega.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{editing ? "Salvar Alterações" : "Criar Entrega"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Excluir Entrega" size="sm">
        <p className="text-sm text-slate-600 mb-4">Tem certeza que deseja excluir esta entrega? Esta ação não pode ser desfeita.</p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirmDelete(null)} className="btn-secondary">Cancelar</button>
          <button onClick={() => remove(confirmDelete.id)} className="btn-danger">Excluir</button>
        </div>
      </Modal>
    </div>
  )
}
