import { memo, useState, useMemo, useCallback, useEffect } from 'react'
import { Plus, Pencil, Trash2, Search, Car, Download, Loader2, User } from 'lucide-react'
import Modal from '../components/Modal'
import { StatusBadge, formatDate } from '../components/ui'
import { statusVeiculo, statusVeiculoOperador, statusVeiculoEntregador, modelos, cores } from '../data/constants'
import { exportToCSV } from '../utils/csv'
import { sanitizeForm, isValidPlaca, sanitizeString } from '../utils/sanitize'
import { useSistema } from '../context/SistemaContext'
import { useToast } from '../context/ToastContext'
import { isAdminUser, isStaffUser } from '../utils/roles'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import * as notificacoesService from '../services/notificacoes'
import { toCamel, formatError } from '../services/_base'

const emptyForm = {
  modelo: '',
  cor: '',
  ano: 2026,
  placa: '',
  chassi: '',
  status: "Em serviço",
  dataEntrega: '',
  clienteId: '',
}

function mapVeiculoRow(r) {
  const v = toCamel(r)
  if (r?.cliente) v.cliente = toCamel(r.cliente)
  return v
}

const ORDER = { 'Atrasado': 0, "Em serviço": 1, 'Pronto': 2, 'Entregue': 3 }

const CHIPS_ALL = [
  { value: 'all', label: 'Todos', dot: 'bg-slate-400' },
  { value: 'Atrasado', label: 'Atrasado', dot: 'bg-red-500' },
  { value: "Em serviço", label: "Em serviço / Estoque", dot: 'bg-blue-500' },
  { value: 'Pronto', label: 'Pronto', dot: 'bg-violet-500' },
  { value: 'Entregue', label: 'Entregue', dot: 'bg-emerald-500' },
]

const RowDesktop = memo(function RowDesktop({ v, onEdit, onDelete }) {
  const clienteNome = v.cliente?.nome
  return (
    <tr className="hover:bg-slate-50/70 transition-colors">
      <td className="table-cell">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-byd-50 flex items-center justify-center flex-shrink-0">
            <Car size={18} className="text-byd-500" />
          </div>
          <div>
            <p className="font-medium text-slate-800">{v.modelo}</p>
            <p className="text-xs text-slate-500">{v.placa}</p>
          </div>
        </div>
      </td>
      <td className="table-cell">
        <p className="text-slate-700">{v.cor}</p>
        <p className="text-xs text-slate-500">{v.ano}</p>
      </td>
      <td className="table-cell">
        <p className="text-slate-700 font-mono text-xs truncate max-w-[180px]" title={v.chassi || ''}>
          {v.chassi || ''}
        </p>
      </td>
      <td className="table-cell">
        {clienteNome ? (
          <div>
            <p className="text-slate-700 truncate max-w-[160px]" title={clienteNome}>{clienteNome}</p>
            {v.cliente?.telefone && (
              <p className="text-xs text-slate-500">{v.cliente.telefone}</p>
            )}
          </div>
        ) : (
          <span className="text-xs text-amber-600">Sem cliente</span>
        )}
      </td>
      <td className="table-cell"><StatusBadge status={v.status} /></td>
      <td className="table-cell text-slate-600">{formatDate(v.dataEntrega)}</td>
      <td className="table-cell text-right">
        <div className="flex items-center justify-end gap-1">
          <button onClick={() => onEdit(v)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-byd-500 transition-colors" aria-label="Editar">
            <Pencil size={16} />
          </button>
          <button onClick={() => onDelete(v)} className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-500 transition-colors" aria-label="Excluir">
            <Trash2 size={16} />
          </button>
        </div>
      </td>
    </tr>
  )
})

const CardMobile = memo(function CardMobile({ v, onEdit, onDelete }) {
  return (
    <div className="card p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-lg bg-byd-50 flex items-center justify-center flex-shrink-0">
            <Car size={20} className="text-byd-500" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-800 truncate">{v.modelo}</p>
            <p className="text-xs text-slate-500 truncate">{v.placa}  {v.ano}</p>
          </div>
        </div>
        <StatusBadge status={v.status} />
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs pt-3 border-t border-slate-100">
        <div>
          <p className="text-slate-500">Cor</p>
          <p className="text-slate-800 font-medium">{v.cor}</p>
        </div>
        <div>
          <p className="text-slate-500">Entrega</p>
          <p className="text-slate-800 font-medium">{formatDate(v.dataEntrega)}</p>
        </div>
        <div className="col-span-2">
          <p className="text-slate-500">Chassi</p>
          <p className="text-slate-800 font-medium font-mono break-all">{v.chassi || ''}</p>
        </div>
        <div className="col-span-2">
          <p className="text-slate-500">Cliente</p>
          <p className="text-slate-800 font-medium flex items-center gap-1.5">
            <User size={12} className="text-slate-400" />
            {v.cliente?.nome || <span className="text-amber-600 font-normal">Sem cliente vinculado</span>}
          </p>
          {v.cliente?.telefone && (
            <p className="text-xs text-slate-500 mt-0.5">{v.cliente.telefone}</p>
          )}
        </div>
      </div>
      <div className="flex gap-2 mt-3">
        <button onClick={() => onEdit(v)} className="btn-secondary flex-1">
          <Pencil size={14} /> Editar
        </button>
        <button onClick={() => onDelete(v)} className="btn-secondary flex-1 text-red-600 hover:bg-red-50">
          <Trash2 size={14} /> Excluir
        </button>
      </div>
    </div>
  )
})

export default function Veiculos({ user } = {}) {
  const { logAction } = useSistema()
  const toast = useToast()
  const isAdmin = isAdminUser(user)
  const isOperador = isStaffUser(user) && !isAdmin
  const isEntregador = user?.perfil === 'entregador'

  const statusOptions = isAdmin
    ? statusVeiculo
    : isEntregador
      ? statusVeiculoEntregador
      : statusVeiculoOperador

  const chips = useMemo(() => {
    if (isAdmin) return CHIPS_ALL
    if (isEntregador) {
      return CHIPS_ALL.filter(c => c.value === 'all' || statusVeiculoEntregador.includes(c.value))
    }
    return CHIPS_ALL.filter(c => c.value === 'all' || statusVeiculoOperador.includes(c.value))
  }, [isAdmin, isEntregador])

  const defaultStatus = isEntregador ? 'Pronto' : "Em serviço"
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(() => ({ ...emptyForm, status: "Em serviço" }))
  const [confirmDelete, setConfirmDelete] = useState(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    const [vRes, cRes] = await Promise.all([
      veiculosService.listar({ pageSize: 500 }),
      clientesService.listar({ pageSize: 500 }),
    ])
    if (vRes.error) {
      toast.error("Falha ao carregar veículos.")
      console.error("[veiculos] listar:", vRes.error)
    } else {
      setVeiculos((vRes.data || []).map(mapVeiculoRow))
    }
    if (cRes.error) {
      console.error("[veiculos] clientes:", cRes.error)
    } else {
      setClientes((cRes.data || []).map((r) => {
        const { cpf, cpfCnpj, ...rest } = r
        return rest
      }))
    }
    setLoading(false)
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const counts = useMemo(() => {
    const c = { all: veiculos.length, 'Atrasado': 0, 'Pronto': 0, "Em serviço": 0, 'Entregue': 0 }
    for (const v of veiculos) { if (c[v.status] !== undefined) c[v.status]++ }
    return c
  }, [veiculos])

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim()
    const matched = veiculos.filter(v => {
      const matchSearch = !term || [
        v.modelo, v.cor, v.placa, v.chassi, v.ano?.toString(), v.cliente?.nome, v.cliente?.telefone,
      ].some(x => x?.toLowerCase().includes(term))
      const matchStatus = filterStatus === 'all' || v.status === filterStatus
      return matchSearch && matchStatus
    })

    return [...matched].sort((a, b) => {
      const oa = ORDER[a.status] ?? 99
      const ob = ORDER[b.status] ?? 99
      if (oa !== ob) return oa - ob
      return (a.modelo || '').localeCompare(b.modelo || '')
    })
  }, [veiculos, search, filterStatus])

  const openCreate = useCallback(() => {
    setEditing(null)
    setForm({ ...emptyForm, status: defaultStatus })
    setModalOpen(true)
  }, [defaultStatus])
  const openEdit = useCallback((v) => {
    setEditing(v.id)
    setForm({
      modelo: v.modelo || '',
      cor: v.cor || '',
      ano: v.ano || 2026,
      placa: v.placa || '',
      chassi: v.chassi || '',
      status: v.status || defaultStatus,
      dataEntrega: v.dataEntrega || '',
      clienteId: v.clienteId || v.cliente?.id || '',
    })
    setModalOpen(true)
  }, [defaultStatus])
  const remove = useCallback(async (id) => {
    const alvo = veiculos.find(v => v.id === id)
    setConfirmDelete(null)
    if (alvo) {
      logAction({
        tipo: "veiculo",
        acao: 'excluir',
        recurso: "Veículo",
        recursoId: id,
        antes: alvo,
        detalhes: `${alvo.modelo} (${alvo.placa}) excluído`,
      })
    }
    const { error } = await veiculosService.excluir(id)
    if (error) {
      toast.error(formatError(error, "Falha ao excluir veículo."))
      return
    }
    setVeiculos(prev => prev.filter(v => v.id !== id))
    toast.success("Veículo excluído.")
  }, [veiculos, logAction, toast])
  const save = useCallback(async (e) => {
    e.preventDefault()

    const safe = sanitizeForm(form, 200)

    safe.placa = sanitizeString(form.placa, 8).toUpperCase().replace(/[^A-Z0-9-]/g, '')
    if (safe.placa && !isValidPlaca(safe.placa)) {
      toast.error("Placa inválida. Use o formato ABC1D23 (Mercosul) ou ABC1234.")
      return
    }
    const payload = {
      ...safe,
      ano: Number(form.ano),

      dataEntrega: form.dataEntrega || null,
      chassi: (form.chassi || '').trim().toUpperCase() || null,
      clienteId: form.clienteId || null,
    }
    if (!payload.clienteId) {
      toast.error("Vincule um cliente ao veículo (chassi → cliente).")
      return
    }
    if (!payload.chassi) {
      toast.error("Informe o chassi do veículo.")
      return
    }
    if (!statusOptions.includes(payload.status)) {
      toast.error(isOperador
        ? "Operador só altera veículos até o status Pronto. Depois disso, o entregador assume."
        : "Status não permitido para o seu perfil.")
      return
    }
    if (isOperador && payload.status === 'Entregue') {
      toast.error("Após Pronto, a entrega fica com o entregador.")
      return
    }
    if (editing) {
      const antes = veiculos.find(v => v.id === editing)
      const { data, error } = await veiculosService.atualizar(editing, payload)
      if (error) {
        toast.error(formatError(error, "Falha ao atualizar veículo."))
        console.error("[veiculos] atualizar:", error)
        return
      }
      if (data) {
        setVeiculos(prev => prev.map(v => v.id === editing ? mapVeiculoRow(data) : v))
      }
      logAction({
        tipo: "veiculo",
        acao: 'editar',
        recurso: "Veículo",
        recursoId: editing,
        antes,
        depois: { ...payload, id: editing },
        detalhes: `${safe.modelo} (${safe.placa}) editado`,
      })

      if (payload.status === 'Pronto' && antes?.status !== 'Pronto') {
        notificacoesService.enviarParaTodosEntregadores({
          titulo: "Veículo pronto para entrega",
          corpo: `${safe.modelo}${safe.placa ? ` (${safe.placa})` : ''} está Pronto — já pode agendar na aba Entregas & Agenda.`,
        }).catch(err => console.error("[veiculos] notificar Pronto:", err))
        toast.success("Veículo Pronto — entregadores já podem ver e agendar.")
      } else {
        toast.success("Veículo atualizado.")
      }
    } else {
      const { data, error } = await veiculosService.criar(payload)
      if (error) {
        toast.error(formatError(error, "Falha ao criar veículo."))
        console.error("[veiculos] criar:", error)
        return
      }
      if (data) {
        setVeiculos(prev => [mapVeiculoRow(data), ...prev])
      }
      logAction({
        tipo: "veiculo",
        acao: 'criar',
        recurso: "Veículo",
        recursoId: data?.id,
        depois: { ...payload, id: data?.id },
        detalhes: `${safe.modelo} (${safe.placa}) criado`,
      })
      if (payload.status === 'Pronto') {
        notificacoesService.enviarParaTodosEntregadores({
          titulo: "Veículo pronto para entrega",
          corpo: `${safe.modelo}${safe.placa ? ` (${safe.placa})` : ''} está Pronto — já pode agendar na aba Entregas & Agenda.`,
        }).catch(err => console.error("[veiculos] notificar Pronto:", err))
        toast.success("Veículo criado como Pronto — entregadores notificados.")
      } else {
        toast.success("Veículo criado.")
      }
    }
    setModalOpen(false)
  }, [editing, form, veiculos, logAction, toast, statusOptions, isOperador])

  const handleExport = useCallback(() => {
    const columns = [
      { key: 'modelo', label: 'Modelo' },
      { key: 'cor', label: 'Cor' },
      { key: 'ano', label: 'Ano' },
      { key: 'placa', label: 'Placa' },
      { key: 'chassi', label: 'Chassi' },
      { key: 'cliente', label: 'Cliente' },
      { key: 'telefone', label: 'Telefone' },
      { key: 'status', label: 'Status' },
      { key: 'dataEntrega', label: "Data de Entrega" },
    ]
    const dados = filtered.map(v => ({
      ...v,
      cliente: v.cliente?.nome || '',
      telefone: v.cliente?.telefone || '',
    }))
    exportToCSV('veiculos_byd', columns, dados)
  }, [filtered])

  const onEditHandler = useCallback((v) => openEdit(v), [openEdit])
  const onDeleteHandler = useCallback((v) => setConfirmDelete(v), [])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando veículos</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            {isOperador ? "Veículos / Estoque" : "Gestão de Veículos"}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {isOperador
              ? `${filtered.length} veículo(s) — fluxo do operador: Em serviço → Pronto`
              : isEntregador
                ? `${filtered.length} veículo(s)  a partir de Pronto até Entregue`
                : `${filtered.length} veículo(s)`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="btn-secondary" title="Exportar lista filtrada como CSV">
            <Download size={16} /> <span className="hidden sm:inline">Exportar CSV</span>
          </button>
          <button onClick={openCreate} className="btn-primary">
            <Plus size={18} /> Novo Veículo
          </button>
        </div>
      </div>

      <div className="card p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por modelo, placa, chassi ou cliente..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {chips.map(chip => {
            const isActive = filterStatus === chip.value
            const qty = counts[chip.value] ?? 0
            return (
              <button
                key={chip.value}
                onClick={() => setFilterStatus(chip.value)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap
                          border transition-all flex-shrink-0
                          ${isActive
                            ? "bg-byd-500 text-white border-byd-500 shadow-sm"
                            : "bg-white text-slate-600 border-slate-200 hover:border-byd-300 hover:bg-byd-50"}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${chip.dot} ${isActive ? "ring-2 ring-white/40" : ''}`} />
                {chip.label}
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold
                                ${isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
                  {qty}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {}
      <div className="hidden md:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-header">Veículo</th>
                <th className="table-header">Cor / Ano</th>
                <th className="table-header">Chassi</th>
                <th className="table-header">Cliente</th>
                <th className="table-header">Status</th>
                <th className="table-header">Entrega</th>
                <th className="table-header text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(v => (
                <RowDesktop key={v.id} v={v} onEdit={onEditHandler} onDelete={onDeleteHandler} />
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    Nenhum veículo encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {}
      <div className="md:hidden space-y-3">
        {filtered.map(v => (
          <CardMobile key={v.id} v={v} onEdit={onEditHandler} onDelete={onDeleteHandler} />
        ))}
        {filtered.length === 0 && (
          <div className="card p-8 text-center text-slate-400">Nenhum veículo encontrado.</div>
        )}
      </div>

      {}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Editar Veículo" : "Novo Veículo"} size="md">
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Modelo *</label>
              <select required value={form.modelo} onChange={e => setForm({ ...form, modelo: e.target.value })} className="input">
                <option value="">Selecione</option>
                {modelos.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cor *</label>
              <select required value={form.cor} onChange={e => setForm({ ...form, cor: e.target.value })} className="input">
                <option value="">Selecione</option>
                {cores.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Ano *</label>
              <input type="number" required min="2020" max="2030" value={form.ano} onChange={e => setForm({ ...form, ano: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Placa *</label>
              <input required value={form.placa} onChange={e => setForm({ ...form, placa: e.target.value.toUpperCase() })} className="input" placeholder="BR0A0B0C" maxLength={8} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Chassi *</label>
              <input
                required
                value={form.chassi}
                onChange={e => setForm({ ...form, chassi: e.target.value.toUpperCase() })}
                className="input font-mono"
                placeholder="9BWXX..."
                maxLength={32}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cliente *</label>
              <select
                required
                value={form.clienteId}
                onChange={e => setForm({ ...form, clienteId: e.target.value })}
                className="input"
              >
                <option value="">Selecione o cliente dono do veículo</option>
                {clientes
                  .slice()
                  .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
                  .map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nome}{c.telefone ? `  ${c.telefone}` : ''}
                    </option>
                  ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Liga o chassi ao cliente; o entregador usa isso para preencher nome e telefone na agenda.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Status</label>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="input">
                {statusOptions.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Data de Entrega (se aplicável)</label>
              <input type="date" value={form.dataEntrega || ''} onChange={e => setForm({ ...form, dataEntrega: e.target.value })} className="input" />
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{editing ? "Salvar Alterações" : "Criar Veículo"}</button>
          </div>
        </form>
      </Modal>

      {}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Excluir Veículo" size="sm">
        <p className="text-sm text-slate-600 mb-4">
          Tem certeza que deseja excluir o veículo <strong className="text-slate-800">{confirmDelete?.modelo} ({confirmDelete?.placa})</strong>?
          Esta ação não pode ser desfeita.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirmDelete(null)} className="btn-secondary">Cancelar</button>
          <button onClick={() => remove(confirmDelete.id)} className="btn-danger">Excluir</button>
        </div>
      </Modal>
    </div>
  )
}
