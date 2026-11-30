import { memo, useState, useMemo, useCallback, useEffect } from 'react'
import {
  Search, Download, Loader2, Car, CalendarDays, CalendarCheck2,
  CheckCircle2, XCircle, Filter, Gem, Loader, Pencil, Save,
} from 'lucide-react'
import Modal from '../components/Modal'
import DeliveryAssignment from '../components/DeliveryAssignment'
import { StatusBadge, formatDate } from '../components/ui'
import { exportToCSV } from '../utils/csv'
import { sanitizeForm, sanitizeString, isValidPlaca } from '../utils/sanitize'
import { useToast } from '../context/ToastContext'
import { useSistema } from '../context/SistemaContext'
import { isSupervisorUser, isStaffUser } from '../utils/roles'
import { temPermissao } from '../utils/permissoes'
import { pacotesEstetica, modelos, cores, statusVeiculo, vendedores } from '../data/constants'
import * as veiculosService from '../services/veiculos'
import * as servicosService from '../services/servicos'
import * as clientesService from '../services/clientes'
import * as agendaService from '../services/agenda'
import { toCamel, formatError } from '../services/_base'

const EMPTY_FORM = {
  modelo: '',
  cor: '',
  ano: 2026,
  placa: '',
  chassi: '',
  vendedor: '',
  dataEntrega: '',
  status: "Em serviço",
  clienteId: '',
  esteticaConcluida: false,
  pacote: '',
}


export default function VeiculosDetalhes({ user } = {}) {
  const toast = useToast()
  const { logAction } = useSistema()
  const isSupervisor = isSupervisorUser(user)
  const isEntregador = user?.perfil === 'entregador'

  const canEdit = isSupervisor && !isEntregador

  const canEditPacote = !isEntregador && temPermissao(user, 'veiculo.alterar_pacote')

  const [loading, setLoading] = useState(true)
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [agendaPorVeiculo, setAgendaPorVeiculo] = useState({})
  const [search, setSearch] = useState('')
  const [filterEstetica, setFilterEstetica] = useState('all')
  const [savingById, setSavingById] = useState({})



  const [modalOpen, setModalOpen] = useState(false)
  const [modalViewOnly, setModalViewOnly] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM }))
  const [submitting, setSubmitting] = useState(false)

  const carregar = useCallback(async () => {
    setLoading(true)
    const [vRes, cRes, aRes] = await Promise.all([
      veiculosService.listar({ pageSize: 500 }),
      clientesService.listar({ pageSize: 500 }),
      agendaService.listar({ pageSize: 500 }),
    ])
    if (vRes.error) {
      toast.error("Falha ao carregar veículos.")
      console.error("[veiculos-detalhes] veiculos:", vRes.error)
    } else {
      setVeiculos((vRes.data || []).map(toCamel))
    }
    if (cRes.error) {
      console.error("[veiculos-detalhes] clientes:", cRes.error)
      setClientes([])
    } else {
      setClientes((cRes.data || []).map((r) => {
        const { cpf, cpfCnpj, ...rest } = r
        return rest
      }))
    }
    if (aRes.error) {
      console.error("[veiculos-detalhes] agenda:", aRes.error)
      setAgendaPorVeiculo({})
    } else {

      const idx = {}
      for (const r of (aRes.data || [])) {
        const c = toCamel(r)
        const vid = c.veiculoId
        if (!vid) continue
        const cur = idx[vid]
        if (!cur || (c.dataFaturamento || '') > (cur.dataFaturamento || '')) idx[vid] = c
      }
      setAgendaPorVeiculo(idx)
    }
    setLoading(false)
  }, [toast])

  useEffect(() => { carregar() }, [carregar])

  const clientesById = useMemo(() => {
    const m = new Map()
    for (const c of clientes) m.set(c.id, c)
    return m
  }, [clientes])

  const rows = useMemo(() => {
    const term = search.toLowerCase().trim()
    return veiculos
      .filter(v => {
        const c = v.cliente?.id ? clientesById.get(v.cliente.id) || v.cliente : v.cliente
        const matchSearch = !term || [
          v.modelo, v.placa, v.chassi,
          v.vendedor,
          c?.nome, c?.telefone,
          v.pacote,
        ].some(x => x?.toString().toLowerCase().includes(term))
        const matchEstetica = filterEstetica === 'all'
          || (filterEstetica === 'sim' && !!v.esteticaConcluida)
          || (filterEstetica === 'nao' && !v.esteticaConcluida)
        return matchSearch && matchEstetica
      })
      .map(v => {
        const c = v.cliente?.id ? clientesById.get(v.cliente.id) || v.cliente : v.cliente
        const ag = agendaPorVeiculo[v.id] || null
        return {
          id: v.id,
          dataFaturamento: ag?.dataFaturamento || v.dataFaturamento || '',
          dataPrevisao: ag?.data || '',
          clienteNome: c?.nome || '',
          clienteId: c?.id || null,
          vendedor: v.vendedor || c?.vendedor || '',
          modelo: v.modelo || '',
          chassi: v.chassi || '',
          esteticaConcluida: !!v.esteticaConcluida,
          pacote: v.pacote || null,
          status: v.status || '',
        }
      })
      .sort((a, b) => {

        if (a.esteticaConcluida !== b.esteticaConcluida) return a.esteticaConcluida ? 1 : -1
        return (a.modelo || '').localeCompare(b.modelo || '', 'pt-BR')
      })
  }, [veiculos, clientesById, agendaPorVeiculo, search, filterEstetica])

  const stats = useMemo(() => ({
    total: rows.length,
    esteticaOk: rows.filter(r => r.esteticaConcluida).length,
    faturamentoOk: rows.filter(r => r.dataFaturamento).length,
    previsaoOk: rows.filter(r => r.dataPrevisao).length,
  }), [rows])

  const patchVeiculo = useCallback(async (id, patch, { silent } = {}) => {
    setSavingById(prev => ({ ...prev, [id]: true }))
    const antes = veiculos.find(v => v.id === id)
    setVeiculos(prev => prev.map(v => v.id === id ? { ...v, ...patch } : v))
    const { data, error } = await veiculosService.atualizar(id, patch)
    setSavingById(prev => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    if (error) {
      if (antes) setVeiculos(prev => prev.map(v => v.id === id ? antes : v))
      toast.error(formatError(error, "Falha ao atualizar veículo."))
      console.error("[veiculos-detalhes] patch:", error)
      return
    }
    if (data) {
      setVeiculos(prev => prev.map(v => v.id === id ? { ...v, ...toCamel(data) } : v))
    }
    if (!silent) {
      logAction?.({
        tipo: "veículo",
        acao: 'editar',
        recurso: "Veículo",
        recursoId: id,
        antes,
        depois: { ...antes, ...patch },
        detalhes: `Edição rápida (visão detalhada)  ${Object.keys(patch).join(", ")}`,
      })
    }
  }, [veiculos, toast, logAction])



  const sincronizarServicos = useCallback(async (veiculoId, { esteticaConcluida, pacote, redefinirEtapas = true }) => {
    try {
      const { data: existente, error: readError } = await servicosService.obterPorVeiculo(veiculoId)
      if (readError) throw readError
      const etapas = Object.fromEntries(['lavagem','pelicula','polimento','vitrificacao'].map(key => [key, {
        ...(existente?.etapas?.[key] || {}),
        status: redefinirEtapas ? (esteticaConcluida ? 'concluido' : 'pendente') : (existente?.etapas?.[key]?.status || 'pendente'),
      }]))
      const pacotes = { ...pacoteDefault(), ...(existente?.pacotes || {}) }
      const PACOTE_LABEL_TO_KEY = { Prata: 'pacote_prata', Gold: 'pacote_ouro', Diamante: 'pacote_diamante' }
      const key = pacote ? PACOTE_LABEL_TO_KEY[pacote] : null
      for (const k of Object.keys(pacotes)) {
        if (key && k === key) pacotes[k] = { ...pacotes[k], ativo: true, status: redefinirEtapas ? (esteticaConcluida ? 'concluido' : 'pendente') : (pacotes[k].status || 'pendente') }
        else pacotes[k] = { ...pacotes[k], ativo: false, status: 'pendente' }
      }
      const {data,error} = await servicosService.upsertPorVeiculo(veiculoId, { etapas, pacotes }, {expectedUpdatedAt:existente?.updated_at || null})
      if(error) throw error
      if(data?.veiculo) setVeiculos(prev=>prev.map(v=>v.id===veiculoId?{...v,...toCamel(data.veiculo),esteticaConcluida:data.status==='concluido',pacote:pacote || null}:v))
      return true
    } catch (e) {
      console.warn("[veiculos-detalhes] sincronização com serviços falhou:", e)
      toast.error(formatError(e, 'Falha ao sincronizar os serviços. Atualize o quadro.'))
      return false
    }
  }, [toast])

  const patchStatusPorEstetica = useCallback((statusAtual, esteticaOk) => {
    if (esteticaOk && (statusAtual === "Em serviço" || statusAtual === 'Atrasado')) return 'Pronto'
    if (!esteticaOk && statusAtual === 'Pronto') return "Em serviço"
    return null
  }, [])

  const toggleEstetica = useCallback(async (r) => {
    if (!canEdit || savingById[r.id]) return
    const next = !r.esteticaConcluida
    setSavingById(prev=>({...prev,[r.id]:true}))
    try {
      const ok = await sincronizarServicos(r.id, { esteticaConcluida: next, pacote: r.pacote || null })
      if(ok) toast.success(next ? 'Estética marcada como concluída.' : 'Estética marcada como pendente.')
    } finally { setSavingById(prev=>({...prev,[r.id]:false})) }
  }, [savingById, toast, canEdit, sincronizarServicos])

  const setPacote = useCallback(async (r, pacote) => {
    if (!canEdit || savingById[r.id]) return
    if (!temPermissao(user, 'veiculo.alterar_pacote')) {toast.error('Você não tem permissão para alterar pacote de estética.');return}
    setSavingById(prev=>({...prev,[r.id]:true}))
    try {
      const ok=await sincronizarServicos(r.id, { esteticaConcluida: !!r.esteticaConcluida, pacote: pacote || null, redefinirEtapas:false })
      if(ok) toast.success(pacote ? 'Pacote definido: '+pacote+'.' : 'Pacote removido.')
    } finally { setSavingById(prev=>({...prev,[r.id]:false})) }
  }, [savingById, toast, canEdit, sincronizarServicos, user])

  const handleExport = useCallback(() => {
    const columns = [
      { key: 'dataFaturamento', label: "Data Faturamento" },
      { key: 'dataPrevisao', label: "Data Previsão" },
      { key: 'clienteNome', label: 'Cliente' },
      { key: 'vendedor', label: 'Vendedor' },
      { key: 'modelo', label: 'Modelo' },
      { key: 'chassi', label: 'Chassi' },
      { key: 'estetica', label: "Estética" },
      { key: 'pacote', label: 'Pacote' },
    ]
    const dados = rows.map(r => ({
      ...r,
      dataFaturamento: r.dataFaturamento ? formatDate(r.dataFaturamento) : '',
      dataPrevisao: r.dataPrevisao ? formatDate(r.dataPrevisao) : '',
      estetica: r.esteticaConcluida ? "Concluída" : "Não",
    }))
    exportToCSV('veiculos_detalhado', columns, dados)
  }, [rows])

  const openDetails = useCallback((r) => {

    const v = veiculos.find(x => x.id === r.id) || r
    const c = v.cliente?.id ? clientesById.get(v.cliente.id) || v.cliente : v.cliente
    setEditingId(v.id)
    setModalViewOnly(!canEdit)
    setForm({
      modelo: v.modelo || '',
      cor: v.cor || '',
      ano: v.ano || 2026,
      placa: v.placa || '',
      chassi: v.chassi || '',
      vendedor: v.vendedor || c?.vendedor || '',
      dataEntrega: v.dataEntrega || '',
      status: v.status || "Em serviço",
      clienteId: c?.id || v.clienteId || '',
      esteticaConcluida: !!v.esteticaConcluida,
      pacote: v.pacote || '',
    })
    setModalOpen(true)
  }, [canEdit, veiculos, clientesById])

  const closeDetails = useCallback(() => {
    if (submitting) return
    setModalOpen(false)
    setEditingId(null)
    setModalViewOnly(false)
    setForm({ ...EMPTY_FORM })
  }, [submitting])

  const saveEdit = useCallback(async (e) => {
    e.preventDefault()


    if (!canEdit || modalViewOnly || !editingId) return
    const safe = sanitizeForm(form, 200)
    safe.placa = sanitizeString(form.placa, 8).toUpperCase().replace(/[^A-Z0-9-]/g, '')
    if (safe.placa && !isValidPlaca(safe.placa)) {
      toast.error("Placa inválida. Use o formato ABC1D23 (Mercosul) ou ABC1234.")
      return
    }
    if (!safe.chassi) {
      toast.error("Informe o chassi do veículo.")
      return
    }
    if (!safe.modelo) {
      toast.error("Selecione o modelo.")
      return
    }
    if (!safe.clienteId) {
      toast.error("Vincule um cliente ao veículo.")
      return
    }

    const payload = {
      modelo: safe.modelo,
      cor: safe.cor || null,
      ano: form.ano ? Number(form.ano) : null,
      placa: safe.placa || null,
      chassi: safe.chassi.trim().toUpperCase(),
      vendedor: safe.vendedor || null,
      dataEntrega: form.dataEntrega || null,
      status: form.status,
      clienteId: form.clienteId || null,
      esteticaConcluida: !!form.esteticaConcluida,
      pacote: form.pacote || null,
    }

    setSubmitting(true)
    const antes = veiculos.find(v => v.id === editingId)

    setVeiculos(prev => prev.map(v => v.id === editingId ? { ...v, ...payload } : v))
    const { data, error } = await veiculosService.atualizar(editingId, payload)
    setSubmitting(false)
    if (error) {
      if (antes) setVeiculos(prev => prev.map(v => v.id === editingId ? antes : v))
      toast.error(formatError(error, "Falha ao atualizar veículo."))
      console.error("[veiculos-detalhes] salvar:", error)
      return
    }
    if (data) {
      setVeiculos(prev => prev.map(v => v.id === editingId ? { ...v, ...toCamel(data) } : v))
    }
    logAction?.({
      tipo: "veículo",
      acao: 'editar',
      recurso: "Veículo",
      recursoId: editingId,
      antes,
      depois: { ...antes, ...payload },
      detalhes: `${payload.modelo} (${payload.placa}) editado via visão detalhada`,
    })
    toast.success("Veículo atualizado.")
    closeDetails()
  }, [canEdit, modalViewOnly, editingId, form, veiculos, toast, logAction, closeDetails])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando visão detalhada</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            Veículos — Visão Detalhada
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {rows.length} veículo(s) no estoque  {stats.esteticaOk} com estética concluída
            {!canEdit && (
              <span className="ml-2 text-amber-600"> modo somente leitura</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="btn-secondary" title="Exportar visão detalhada como CSV">
            <Download size={16} /> <span className="hidden sm:inline">Exportar CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile icon={Car} label="Veículos" value={stats.total} color="bg-byd-50 text-byd-600" />
        <StatTile icon={CalendarDays} label="Com previsão" value={stats.previsaoOk} color="bg-violet-50 text-violet-600" />
        <StatTile icon={CalendarCheck2} label="Faturados" value={stats.faturamentoOk} color="bg-emerald-50 text-emerald-600" />
        <StatTile icon={CheckCircle2} label="Estética ok" value={stats.esteticaOk} color="bg-amber-50 text-amber-600" />
      </div>

      <div className="card p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por modelo, chassi, cliente, vendedor ou pacote..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          <Filter size={14} className="text-slate-400 flex-shrink-0" />
          {[
            { value: 'all', label: 'Todos' },
            { value: 'sim', label: "Estética concluída" },
            { value: 'nao', label: "Estética pendente" },
          ].map(opt => {
            const active = filterEstetica === opt.value
            return (
              <button
                key={opt.value}
                onClick={() => setFilterEstetica(opt.value)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap
                          border transition-all flex-shrink-0
                          ${active
                            ? "bg-byd-500 text-white border-byd-500 shadow-sm"
                            : "bg-white text-slate-600 border-slate-200 hover:border-byd-300 hover:bg-byd-50"}`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="hidden md:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-header">Data Faturamento</th>
                <th className="table-header">Data Previsão</th>
                <th className="table-header">Cliente</th>
                <th className="table-header">Vendedor</th>
                <th className="table-header">Modelo</th>
                <th className="table-header">Chassi</th>
                <th className="table-header text-center">Estética</th>
                <th className="table-header text-center">Pacote</th>
                {canEdit && <th className="table-header text-right">Ações</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(r => (
                <RowDesktop
                  key={r.id}
                  r={r}
                  saving={!!savingById[r.id]}
                  canEdit={canEdit}
                  canEditPacote={canEditPacote}
                  onToggleEstetica={toggleEstetica}
                  onSetPacote={setPacote}
                  onOpen={openDetails}
                />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={canEdit ? 9 : 8} className="text-center py-12 text-slate-400">
                    Nenhum veículo encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="md:hidden space-y-3">
        {rows.map(r => (
          <RowMobile
            key={r.id}
            r={r}
            saving={!!savingById[r.id]}
            canEdit={canEdit}
            canEditPacote={canEditPacote}
            onToggleEstetica={toggleEstetica}
            onSetPacote={setPacote}
            onOpen={openDetails}
          />
        ))}
        {rows.length === 0 && (
          <div className="card p-8 text-center text-slate-400">Nenhum veículo encontrado.</div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={closeDetails}
        title={modalViewOnly
          ? "Detalhes do veículo (somente leitura)"
          : "Editar veículo (visão detalhada)"}
        size="lg"
      >
        <form onSubmit={saveEdit} className="space-y-4">
          {isStaffUser(user) && editingId && <DeliveryAssignment vehicleId={editingId} />}
          {modalViewOnly && (
            <div className="rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-xs px-3 py-2">
              Você está visualizando os dados do veículo. Apenas o supervisor pode editar.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Modelo *</label>
              <select required disabled={modalViewOnly} value={form.modelo} onChange={e => setForm({ ...form, modelo: e.target.value })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed">
                <option value="">Selecione</option>
                {modelos.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cor</label>
              <select disabled={modalViewOnly} value={form.cor} onChange={e => setForm({ ...form, cor: e.target.value })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed">
                <option value="">Selecione</option>
                {cores.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Ano</label>
              <input type="number" min="2020" max="2030" disabled={modalViewOnly} value={form.ano} onChange={e => setForm({ ...form, ano: e.target.value })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Placa *</label>
              <input required disabled={modalViewOnly} value={form.placa} onChange={e => setForm({ ...form, placa: e.target.value.toUpperCase() })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed" placeholder="BR0A0B0C" maxLength={8} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Chassi *</label>
              <input required disabled={modalViewOnly} value={form.chassi} onChange={e => setForm({ ...form, chassi: e.target.value.toUpperCase() })} className="input font-mono disabled:bg-slate-50 disabled:cursor-not-allowed" maxLength={32} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Vendedor</label>
              <select
                disabled={modalViewOnly}
                value={vendedores.includes(form.vendedor) ? form.vendedor : ''}
                onChange={e => setForm({ ...form, vendedor: e.target.value })}
                className="input disabled:bg-slate-50 disabled:cursor-not-allowed"
              >
                <option value="">Selecione o vendedor</option>
                {vendedores.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Cliente *</label>
              <select required disabled={modalViewOnly} value={form.clienteId} onChange={e => setForm({ ...form, clienteId: e.target.value })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed">
                <option value="">Selecione o cliente</option>
                {clientes
                  .slice()
                  .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
                  .map(c => (
                    <option key={c.id} value={c.id}>
                      {c.nome}{c.telefone ? `  ${c.telefone}` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Status</label>
              <select disabled={modalViewOnly} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed">
                {statusVeiculo.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Data de Entrega</label>
              <input type="date" disabled={modalViewOnly} value={form.dataEntrega || ''} onChange={e => setForm({ ...form, dataEntrega: e.target.value })} className="input disabled:bg-slate-50 disabled:cursor-not-allowed" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Pacote</label>
              <select data-package={form.pacote || undefined} disabled={modalViewOnly} value={form.pacote} onChange={e => setForm({ ...form, pacote: e.target.value })} className="package-chip input disabled:bg-slate-50 disabled:cursor-not-allowed">
                <option value="">Sem pacote</option>
                {pacotesEstetica.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Estética</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={modalViewOnly}
                  onClick={() => setForm({ ...form, esteticaConcluida: !form.esteticaConcluida })}
                  className={`semantic-status ${form.esteticaConcluida ? 'status-success' : 'status-warning'} inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border transition-colors
                            disabled:opacity-60 disabled:cursor-not-allowed
                            ${form.esteticaConcluida
                              ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                              : "bg-amber-100 text-amber-700 border-amber-200"}`}
                >
                  {form.esteticaConcluida ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                  {form.esteticaConcluida ? "Concluída" : 'Pendente'}
                </button>
                <span className="text-xs text-slate-500">
                  {modalViewOnly
                    ? "Somente supervisor pode alterar."
                    : "Clique para alternar entre pronta e pendente."}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={closeDetails} className="btn-secondary" disabled={submitting}>
              {modalViewOnly ? 'Fechar' : 'Cancelar'}
            </button>
            {!modalViewOnly && (
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? <Loader size={14} className="animate-spin" /> : <Save size={14} />}
                Salvar Alterações
              </button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  )
}

const StatTile = memo(function StatTile({ icon: Icon, label, value, color }) {
  return (
    <div className="card p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
        <Icon size={20} />
      </div>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-2xl font-bold text-slate-800">{value}</p>
      </div>
    </div>
  )
})

const RowDesktop = memo(function RowDesktop({ r, saving, canEdit, canEditPacote, onToggleEstetica, onSetPacote, onOpen }) {
  return (
    <tr className="hover:bg-slate-50/70 transition-colors">
      <td className="table-cell">
        <DataCell value={r.dataFaturamento} icon={CalendarCheck2} accent="emerald" />
      </td>
      <td className="table-cell">
        <DataCell value={r.dataPrevisao} icon={CalendarDays} accent="violet" />
      </td>
      <td className="table-cell">
        <p className="text-slate-800 font-medium truncate max-w-[200px]" title={r.clienteNome}>
          {r.clienteNome}
        </p>
      </td>
      <td className="table-cell">
        <p className="text-slate-700 truncate max-w-[160px]" title={r.vendedor}>{r.vendedor}</p>
      </td>
      <td className="table-cell">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-byd-50 flex items-center justify-center flex-shrink-0">
            <Car size={14} className="text-byd-500" />
          </div>
          <p className="text-slate-800 font-medium">{r.modelo}</p>
        </div>
      </td>
      <td className="table-cell">
        <p className="font-mono text-xs text-slate-700 truncate max-w-[200px]" title={r.chassi}>
          {r.chassi}
        </p>
      </td>
      <td className="table-cell text-center">
        <EsteticaToggle
          concluida={r.esteticaConcluida}
          saving={saving}
          disabled={!canEdit}
          onToggle={() => onToggleEstetica(r)}
        />
      </td>
      <td className="table-cell text-center">
        <PacoteSelect
          value={r.pacote}
          saving={saving}
          disabled={!canEdit || !canEditPacote}
          onChange={(p) => onSetPacote(r, p)}
        />
      </td>
      <td className="table-cell text-right">
        <button
          onClick={() => onOpen(r)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 border border-slate-200 hover:bg-byd-50 hover:text-byd-600 hover:border-byd-200 transition-colors"
          title={canEdit
            ? "Editar todas as informações do veículo"
            : "Ver todas as informações do veículo (somente leitura)"}
        >
          <Pencil size={12} /> {canEdit ? 'Editar' : "Ver detalhes"}
        </button>
      </td>
    </tr>
  )
})

const RowMobile = memo(function RowMobile({ r, saving, canEdit, canEditPacote, onToggleEstetica, onSetPacote, onOpen }) {
  return (
    <div className="card p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-md bg-byd-50 flex items-center justify-center flex-shrink-0">
            <Car size={16} className="text-byd-500" />
          </div>
          <p className="font-semibold text-slate-800 truncate">{r.modelo}</p>
        </div>
        <EsteticaBadge concluida={r.esteticaConcluida} />
      </div>
      <p className="font-mono text-xs text-slate-600 break-all">{r.chassi}</p>
      <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100">
        <Field label="Cliente" value={r.clienteNome} />
        <Field label="Vendedor" value={r.vendedor} />
        <Field label="Previsão" value={r.dataPrevisao ? formatDate(r.dataPrevisao) : ''} />
        <Field label="Faturado" value={r.dataFaturamento ? formatDate(r.dataFaturamento) : ''} />
      </div>
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <button
          onClick={() => onToggleEstetica(r)}
          disabled={saving || !canEdit}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border transition-colors
                    ${r.esteticaConcluida
                      ? "bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200"
                      : "bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200"}
                    disabled:opacity-60 disabled:cursor-not-allowed`}
          aria-label={r.esteticaConcluida ? "Marcar estética como pendente" : "Marcar estética como concluída"}
        >
          {saving ? <Loader size={12} className="animate-spin" /> : (r.esteticaConcluida ? <CheckCircle2 size={12} /> : <XCircle size={12} />)}
          {r.esteticaConcluida ? "Estética pronta" : "Estética pendente"}
        </button>
        <PacoteSelect
          value={r.pacote}
          saving={saving}
          disabled={!canEdit || !canEditPacote}
          onChange={(p) => onSetPacote(r, p)}
          compact
        />
      </div>
      <button
        onClick={() => onOpen(r)}
        className="w-full mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-slate-700 border border-slate-200 hover:bg-byd-50 hover:text-byd-600 hover:border-byd-200 transition-colors"
        title={canEdit
          ? "Editar todas as informações do veículo"
          : "Ver todas as informações do veículo (somente leitura)"}
      >
        <Pencil size={12} /> {canEdit ? "Editar todas as informações" : "Ver detalhes"}
      </button>
    </div>
  )
})

function Field({ label, value }) {
  return (
    <div>
      <p className="text-slate-500">{label}</p>
      <p className="text-slate-800 font-medium truncate" title={value}>{value}</p>
    </div>
  )
}

function DataCell({ value, icon: Icon, accent }) {
  if (!value) {
    return <span className="text-xs text-slate-400"></span>
  }
  const colorMap = {
    emerald: "bg-emerald-50 text-emerald-600",
    violet: "bg-violet-50 text-violet-600",
  }
  return (
    <div className="flex items-center gap-1.5">
      <span className={`w-6 h-6 rounded ${colorMap[accent] || "bg-slate-100 text-slate-500"} flex items-center justify-center flex-shrink-0`}>
        <Icon size={12} />
      </span>
      <span className="text-slate-700">{formatDate(value)}</span>
    </div>
  )
}

function EsteticaBadge({ concluida }) {
  if (concluida) {
    return (
      <span className="badge border semantic-status status-success">
        <CheckCircle2 size={12} /> Concluída
      </span>
    )
  }
  return (
    <span className="badge border semantic-status status-warning">
      <XCircle size={12} /> Pendente
    </span>
  )
}


function EsteticaToggle({ concluida, saving, disabled, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={saving || disabled}
      className={`semantic-status ${concluida ? 'status-success' : 'status-warning'} inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors
                disabled:opacity-60 disabled:cursor-not-allowed
                ${concluida
                  ? "bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200"
                  : "bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-200"}`}
      title={disabled
        ? "Somente supervisor pode alterar"
        : (concluida ? "Clique para marcar como pendente" : "Clique para marcar como concluída")}
      aria-label={concluida ? "Marcar estética como pendente" : "Marcar estética como concluída"}
    >
      {saving ? <Loader size={12} className="animate-spin" /> : (concluida ? <CheckCircle2 size={12} /> : <XCircle size={12} />)}
      {concluida ? 'Pronta' : 'Pendente'}
    </button>
  )
}

const PACOTE_STYLES = {
  Prata:    { bg: 'bg-slate-100',   text: 'text-slate-700',   border: 'border-slate-300',   ring: 'ring-slate-300',   dot: 'bg-slate-400' },
  Gold:     { bg: 'bg-amber-100',   text: 'text-amber-800',   border: 'border-amber-300',   ring: 'ring-amber-300',   dot: 'bg-amber-500' },
  Diamante: { bg: 'bg-violet-100',  text: 'text-violet-800',  border: 'border-violet-300',  ring: 'ring-violet-300',  dot: 'bg-violet-500' },
}


function PacoteSelect({ value, saving, disabled, onChange, compact = false }) {
  const isActive = (p) => value === p
  const handleClick = (p) => {
    if (saving || disabled) return
    onChange(value === p ? '' : p)
  }
  return (
    <div className="inline-flex items-center gap-1">
      {compact && <Gem size={12} className="text-slate-400 flex-shrink-0" />}
      {pacotesEstetica.map(p => {
        const style = PACOTE_STYLES[p]
        const active = isActive(p)
        return (
          <button
            key={p}
            data-package={active ? p : undefined}
            type="button"
            onClick={() => handleClick(p)}
            disabled={saving || disabled}
            title={disabled
              ? "Somente supervisor pode alterar"
              : (active ? `Remover pacote ${p}` : `Selecionar pacote ${p}`)}
            className={`package-chip px-2 py-1 rounded-md text-[11px] font-semibold border transition-all
                      disabled:opacity-60 disabled:cursor-not-allowed
                      ${active
                        ? `${style.bg} ${style.text} ${style.border} ring-1 ${style.ring}`
                        : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"}`}
          >
            <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle ${active ? style.dot : 'bg-slate-300'}`} />
            {p}
          </button>
        )
      })}
    </div>
  )
}
