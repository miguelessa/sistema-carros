import { lazy, Suspense } from 'react'
import { useDeferredValue } from 'react'
import KanbanBoard from '../components/KanbanBoard'
import { AGENDA_COLUMNS, agendaStage } from '../utils/kanban'
import { memo, useState, useMemo, useCallback, useEffect, useRef } from 'react'
import {
  Calendar, Plus, Pencil, Trash2, Search, Filter, Clock, MapPin, CheckCircle2,
  CalendarClock, AlertCircle, Phone, Hash, User as UserIcon, Car, UserCheck,
  MessageSquarePlus, Loader2, FileText, ClipboardList, Truck, CalendarPlus,
} from 'lucide-react'
import Modal from '../components/Modal'
import SolicitacaoModal from '../components/SolicitacaoModal'
import ConclusaoEntregaModal from '../components/ConclusaoEntregaModal'
import { StatusBadge } from '../components/ui'
import { sanitizeString, sanitizeForm } from '../utils/sanitize'
import { useSistema } from '../context/SistemaContext'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import * as agendaService from '../services/agenda'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import * as entregasService from '../services/entregas'
import { toCamel, formatError } from '../services/_base'
import { useVeiculosRealtime } from '../hooks/useVeiculosRealtime'

const OperationalPanel = lazy(() => import('../components/OperationalPanel'))

function emptyForm(hoje) {
  return {
    nome: '',
    telefone: '',
    data: hoje,
    hora: '',
    local: '',
    chassi: '',
    clienteId: '',
    veiculoId: '',
    servicos: '',
    dataFaturamento: '',
    status: 'pendente',
  }
}

function horaAgora() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function normalizarCliente(c) {
  if (!c) return null
  const x = toCamel(c)
  const { cpf, cpfCnpj, ...rest } = x
  return rest
}

function clienteDoVeiculo(v, lista = []) {
  const nested = v?.cliente ? normalizarCliente(v.cliente) : null
  const id = v?.clienteId || v?.cliente_id || nested?.id
  return (id && lista.find(c => c.id === id)) || nested || null
}

function fillFromVeiculo(v, cliente, hoje, prev = null) {
  const c = cliente || clienteDoVeiculo(v) || null
  const base = prev ? { ...prev } : emptyForm(hoje)
  const localHint = [c?.estado, c?.email].filter(Boolean).join("  ")
  return {
    ...base,
    data: base.data || hoje,
    hora: base.hora || horaAgora(),
    chassi: String(v?.chassi || '').toUpperCase(),
    veiculoId: v?.id || '',
    clienteId: c?.id || v?.clienteId || v?.cliente_id || '',

    nome: c?.nome || '',
    telefone: maskPhone(c?.telefone || ''),
    local: c ? (localHint || base.local || '') : (base.local || ''),
    dataFaturamento: base.dataFaturamento || v?.dataFaturamento || '',
    status: base.status || 'pendente',
  }
}

function labelVeiculo(v) {
  if (!v) return ''
  const parts = [v.modelo, v.placa, v.cor].filter(Boolean)
  const chassi = v.chassi ? String(v.chassi).slice(-8) : ''
  return `${parts.join("  ")}${chassi ? `  ${chassi}` : ''}`
}

function maskPhone(v) {
  v = String(v || '').replace(/\D/g, '').slice(0, 11)
  if (v.length <= 10) return v.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, '$1-$2')
  return v.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, '$1-$2')
}

const CompromissoCard = memo(function CompromissoCard({
  c, hoje, cliente, veiculo, entregador, onEdit, onDelete, onToggle, onSolicitar, onEntregar, isHojeView,
}) {
  const isHoje = c.data === hoje
  const isDone = c.status === 'concluido'
  const dataFaturamento = c.dataFaturamento || veiculo?.dataFaturamento
  const servicos = c.servicos
  const vendedor = cliente?.vendedor || veiculo?.vendedor

  return (
    <div className={`card p-4 hover:shadow-md transition-shadow ${isDone ? 'opacity-70' : ''}`}>
      <div className="flex items-start gap-3 mb-2">
        <button
          onClick={() => onToggle(c)}
          className={`w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-all
                    ${isDone ? "bg-emerald-500 border-emerald-500 text-white" : "border-slate-300 hover:border-emerald-400"}`}
          aria-label={isDone ? "Marcar como pendente" : "Marcar como concluído"}
        >
          {isDone && <CheckCircle2 size={14} />}
        </button>
        <div className="flex-1 min-w-0">
          <p className={`font-semibold truncate ${isDone ? "line-through text-slate-500" : 'text-slate-800'}`}>{c.nome}</p>
          {c.telefone && (
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
              <Phone size={10} /> {c.telefone}
            </p>
          )}
          {entregador && (
            <p className="text-xs text-byd-600 mt-0.5 flex items-center gap-1 truncate">
              <UserCheck size={10} className="flex-shrink-0" />
              <span className="truncate">{entregador.nome}</span>
            </p>
          )}
        </div>
        <div className="flex gap-0.5 flex-shrink-0">
          <button onClick={() => onSolicitar?.(c)} className="p-1.5 rounded text-slate-400 hover:bg-amber-50 hover:text-amber-600 transition-colors" title="Solicitar alteração ao gestor" aria-label="Solicitar alteração">
            <MessageSquarePlus size={14} />
          </button>
          <button onClick={() => onEdit(c)} className="p-1.5 rounded text-slate-400 hover:bg-slate-100 hover:text-byd-500 transition-colors" aria-label="Editar">
            <Pencil size={14} />
          </button>
          <button onClick={() => onDelete(c)} className="p-1.5 rounded text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors" aria-label="Excluir">
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="space-y-1 text-xs text-slate-600 ml-9">
        <p className="flex items-center gap-1.5">
          <Clock size={12} className="text-slate-400 flex-shrink-0" />
          <span className={isHoje ? "font-medium text-byd-600" : ''}>{c.hora || ''}</span>
          <span className="text-slate-300"></span>
          <Calendar size={12} className="text-slate-400 flex-shrink-0" />
          <span className={isHoje ? "font-medium text-byd-600" : ''}>
            {new Date(c.data + 'T00:00:00').toLocaleDateString('pt-BR')}
          </span>
          {isHoje && !isHojeView && (
            <span className="badge bg-amber-100 text-amber-700 border border-amber-200 text-[10px]">hoje</span>
          )}
        </p>
        {dataFaturamento && (
          <p className="flex items-center gap-1.5">
            <FileText size={12} className="text-emerald-500 flex-shrink-0" />
            <span>Faturado em {new Date(dataFaturamento + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
          </p>
        )}
        {vendedor && (
          <p className="flex items-center gap-1.5 truncate">
            <UserCheck size={12} className="text-slate-400 flex-shrink-0" />
            <span className="truncate">Vendedor: <strong className="text-slate-700">{vendedor}</strong></span>
          </p>
        )}
        {veiculo && (
          <p className="flex items-center gap-1.5 truncate">
            <Car size={12} className="text-violet-500 flex-shrink-0" />
            <span className="truncate">
              {veiculo.modelo}
              {veiculo.cor && `  ${veiculo.cor}`}
              {veiculo.placa && `  ${veiculo.placa}`}
            </span>
          </p>
        )}
        {c.chassi && (
          <p className="flex items-center gap-1.5">
            <Hash size={12} className="text-slate-400 flex-shrink-0" />
            <span className="truncate font-mono text-[11px]">{c.chassi}</span>
          </p>
        )}
        {servicos && (
          <p className="flex items-start gap-1.5">
            <ClipboardList size={12} className="text-slate-400 flex-shrink-0 mt-0.5" />
            <span className="truncate">{servicos}</span>
          </p>
        )}
        {c.local && (
          <p className="flex items-center gap-1.5">
            <MapPin size={12} className="text-slate-400 flex-shrink-0" />
            <span className="truncate">{c.local}</span>
          </p>
        )}
        {!isDone && veiculo && onEntregar && (
          <button
            onClick={() => onEntregar(c)}
            className="btn-primary !px-2.5 !py-1 text-xs mt-2"
          >
            <CheckCircle2 size={12} /> Entregar
          </button>
        )}
      </div>
    </div>
  )
})

const ProntoRow = memo(function ProntoRow({ v, cliente, jaAgendado, onAgendar, onEntregar }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors">
      <div className="w-9 h-9 rounded-lg bg-violet-50 flex items-center justify-center flex-shrink-0">
        <Car size={16} className="text-violet-600" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-800 truncate">
          {v.modelo}
          {v.placa ? <span className="text-slate-400 font-normal">  {v.placa}</span> : null}
        </p>
        <p className="text-xs text-slate-500 truncate">
          {cliente?.nome || "Sem cliente vinculado"}
          {v.chassi ? `  ${v.chassi.slice(-8)}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {jaAgendado ? (
          <span className="badge bg-amber-100 text-amber-700 border border-amber-200 text-[10px]">
            Na agenda
          </span>
        ) : (
          <button
            onClick={() => onAgendar(v)}
            className="btn-primary !px-2.5 !py-1.5 text-xs"
            title="Marcar entrega na agenda"
          >
            <CalendarPlus size={14} /> Agendar
          </button>
        )}
        {onEntregar && (
          <button
            onClick={() => onEntregar(v)}
            className="btn-secondary !px-2 !py-1.5 text-xs text-emerald-700 hover:bg-emerald-50"
            title="Concluir entrega"
          >
            <CheckCircle2 size={14} />
          </button>
        )}
      </div>
    </div>
  )
})


export default function EntregasAgenda({ user }) {
  const { logAction, addSolicitacao } = useSistema()
  const toast = useToast()
  const { profile } = useAuth()

  const [agenda, setAgenda] = useState([])
  const [historyItem,setHistoryItem]=useState(null)
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [loading, setLoading] = useState(true)

  const [agendaView, setAgendaView] = useState('dia')                   
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [filterStatus, setFilterStatus] = useState('all')
  const [searchProntos, setSearchProntos] = useState('')
  const deferredSearchProntos = useDeferredValue(searchProntos)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm(''))
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [solicitar, setSolicitar] = useState(null)
  const [conclusao, setConclusao] = useState(null)
  const [chassiStatus, setChassiStatus] = useState(null)                                          
  const autofillLockRef = useRef(false)

  const HOJE = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const HOJE_LABEL = useMemo(
    () => new Date(HOJE + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }),
    [HOJE],
  )

  const getAgendaStage = useCallback(item => agendaStage(item, HOJE), [HOJE])
  const clientesById = useMemo(() => new Map(clientes.map(c => [c.id, c])), [clientes])
  const veiculosById = useMemo(() => new Map(veiculos.map(v => [v.id, v])), [veiculos])

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const [aRes, vRes, cRes] = await Promise.all([
        agendaService.listar({ pageSize: 500 }),
        veiculosService.listar({ pageSize: 500 }),
        clientesService.listar({ pageSize: 500 }),
      ])
      if (aRes.error) {
        toast.error("Falha ao carregar agenda.")
        console.error("[entregas-agenda] listar:", aRes.error)
      } else {
        setAgenda((aRes.data || []).map(toCamel))
      }
      if (vRes.error) console.error("[entregas-agenda] veiculos:", vRes.error)
      let listaClientes = []
      if (cRes.error) console.error("[entregas-agenda] clientes:", cRes.error)
      else listaClientes = (cRes.data || []).map((r) => {
        const { cpf, cpfCnpj, ...rest } = r
        return rest
      })

      if (!vRes.error) {
        const rows = (vRes.data || []).map((r) => {
          const v = toCamel(r)
          if (r.cliente) v.cliente = normalizarCliente(r.cliente)
          return v
        })
        setVeiculos(rows)
        for (const c of rows.map(v => v.cliente).filter(Boolean)) {
          if (c.id && !listaClientes.some(x => x.id === c.id)) listaClientes.push(c)
        }
      }
      setClientes(listaClientes)
    } catch (err) {
      console.error("[entregas-agenda] carregar falhou:", err)
    } finally {
      setLoading(false)
    }

  }, [])

  useEffect(() => { carregar() }, [carregar])

  const onVeiculoRealtime = useCallback(({ type, row, old }) => {
    if (type === 'DELETE') {
      const id = old?.id
      if (id) setVeiculos(prev => prev.filter(v => v.id !== id))
      return
    }
    if (!row?.id) return

    const rowCamel = toCamel(row)
    if (row.cliente) rowCamel.cliente = normalizarCliente(row.cliente)

    setVeiculos(prev => {
      const idx = prev.findIndex(v => v.id === rowCamel.id)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], ...rowCamel }
        return next
      }
      if (rowCamel.status === 'Pronto') return [rowCamel, ...prev]
      return prev
    })

    if (rowCamel.cliente) {
      setClientes(prev => prev.some(c => c.id === rowCamel.cliente.id) ? prev : [...prev, rowCamel.cliente])
    }

    if (rowCamel.status === 'Pronto' && old?.status !== 'Pronto') {
      toast.success(`${rowCamel.modelo || "Veículo"} ficou Pronto — pode agendar.`)
    }
  }, [toast])

  useVeiculosRealtime(onVeiculoRealtime)

  const meus = useMemo(
    () => agenda.filter(a => a.entregadorId === user.id),
    [agenda, user],
  )

  const idsAgendadosPendentes = useMemo(() => {
    const set = new Set()
    for (const a of agenda) {
      if (a.status === 'pendente' && a.veiculoId) set.add(a.veiculoId)
    }
    return set
  }, [agenda])

  const prontos = useMemo(() => {
    const term = deferredSearchProntos.toLowerCase().trim()
    return veiculos
      .filter(v => v.status === 'Pronto')
      .filter(v => {
        if (!term) return true
        const c = clienteDoVeiculo(v, clientes)
        return [v.modelo, v.placa, v.chassi, c?.nome].some(x => x?.toLowerCase().includes(term))
      })
      .sort((a, b) => {
        const aAg = idsAgendadosPendentes.has(a.id) ? 1 : 0
        const bAg = idsAgendadosPendentes.has(b.id) ? 1 : 0
        if (aAg !== bAg) return aAg - bAg
        return (a.modelo || '').localeCompare(b.modelo || '')
      })
  }, [veiculos, clientes, deferredSearchProntos, idsAgendadosPendentes])

  const filtrados = useMemo(() => {
    const term = deferredSearch.toLowerCase().trim()
    return meus
      .filter(c => filterStatus === 'all' || c.status === filterStatus)
      .filter(c => {
        if (!term) return true
        return [c.nome, c.telefone, c.local, c.chassi].some(x => x?.toLowerCase().includes(term))
      })
      .sort((a, b) => {
        const cmpData = a.data.localeCompare(b.data)
        return cmpData !== 0 ? cmpData : (a.hora || '').localeCompare(b.hora || '')
      })
  }, [meus, deferredSearch, filterStatus])

  const agendaDoDia = useMemo(
    () => filtrados.filter(c => c.data === HOJE),
    [filtrados, HOJE],
  )

  const lista = agendaView === 'dia' ? agendaDoDia : filtrados

  const stats = useMemo(() => ({
    prontosLivres: prontos.filter(v => !idsAgendadosPendentes.has(v.id)).length,
    prontosTotal: prontos.length,
    hoje: agendaDoDia.length,
    pendentes: meus.filter(c => c.status === 'pendente').length,
  }), [prontos, idsAgendadosPendentes, agendaDoDia, meus])

  const veiculoPorChassi = useMemo(() => {
    const chassi = (form.chassi || '').trim().toUpperCase()
    if (!chassi) return null
    return veiculos.find(v => (v.chassi || '').toUpperCase() === chassi) || null
  }, [form.chassi, veiculos])

  const veiculoSelecionado = useMemo(() => {
    if (form.veiculoId) {
      return veiculos.find(v => v.id === form.veiculoId) || veiculoPorChassi || null
    }
    return veiculoPorChassi
  }, [form.veiculoId, veiculos, veiculoPorChassi])

  const veiculoBloqueadoEntregue = veiculoSelecionado?.status === 'Entregue'

  const veiculosParaSelect = useMemo(() => {
    const livres = veiculos.filter(v =>
      v.status === 'Pronto' && (!idsAgendadosPendentes.has(v.id) || v.id === form.veiculoId),
    )
    if (form.veiculoId && !livres.some(v => v.id === form.veiculoId)) {
      const atual = veiculos.find(v => v.id === form.veiculoId)
      if (atual) return [atual, ...livres]
    }
    return livres
  }, [veiculos, idsAgendadosPendentes, form.veiculoId])

  const resolverClienteDoVeiculo = useCallback(async (v) => {
    if (!v) return null
    let cliente = clienteDoVeiculo(v, clientes)
    let veiculo = v

    if (!cliente || !(cliente.nome || cliente.telefone)) {
      const chassi = String(v.chassi || '').trim().toUpperCase()
      let remoto = null
      if (chassi) {
        const { data } = await veiculosService.obterPorChassi(chassi)
        remoto = data
      } else if (v.id) {
        const { data } = await veiculosService.obter(v.id)
        remoto = data
      }
      if (remoto) {
        const row = toCamel(remoto)
        if (remoto.cliente) row.cliente = normalizarCliente(remoto.cliente)
        veiculo = { ...v, ...row }
        setVeiculos(prev => {
          const idx = prev.findIndex(x => x.id === veiculo.id)
          if (idx < 0) return prev
          const next = [...prev]
          next[idx] = { ...next[idx], ...veiculo }
          return next
        })
        cliente = clienteDoVeiculo(veiculo, clientes) || row.cliente || null
      }
    }

    const clienteId = veiculo.clienteId || veiculo.cliente_id || cliente?.id
    if ((!cliente || !cliente.nome) && clienteId) {
      const { data } = await clientesService.obter(clienteId)
      if (data) {
        cliente = normalizarCliente(data)
        setClientes(prev => prev.some(x => x.id === cliente.id) ? prev : [...prev, cliente])
      }
    }
    return cliente
  }, [clientes])

  const aplicarVeiculo = useCallback(async (veiculoId, { resetDatas = false } = {}) => {
    if (!veiculoId) {
      setChassiStatus(null)
      setForm(prev => ({
        ...prev,
        veiculoId: '',
        clienteId: '',
        chassi: '',
        nome: '',
        telefone: '',
        local: '',
        dataFaturamento: '',
      }))
      return
    }
    const v = veiculos.find(x => x.id === veiculoId)
    if (!v) return
    const cliente = await resolverClienteDoVeiculo(v)
    autofillLockRef.current = true
    setForm(prev => {
      const base = resetDatas
        ? { ...emptyForm(HOJE), servicos: prev.servicos || '', status: prev.status || 'pendente' }
        : prev
      return fillFromVeiculo(v, cliente, HOJE, base)
    })
    setChassiStatus(v.status === 'Entregue' ? 'entregue' : 'ok')
    queueMicrotask(() => { autofillLockRef.current = false })
  }, [veiculos, resolverClienteDoVeiculo, HOJE])

  useEffect(() => {
    if (!modalOpen || autofillLockRef.current) return
    const chassi = (form.chassi || '').trim().toUpperCase()
    if (!chassi) {
      setChassiStatus(null)
      return
    }
    if (!veiculoPorChassi) {
      setChassiStatus('not-found')
      return
    }
    if (veiculoPorChassi.status === 'Entregue') {
      setChassiStatus('entregue')
      return
    }
    if (form.veiculoId === veiculoPorChassi.id && form.nome) {
      setChassiStatus('ok')
      return
    }
    let cancelled = false
    ;(async () => {
      const cliente = await resolverClienteDoVeiculo(veiculoPorChassi)
      if (cancelled || autofillLockRef.current) return
      setChassiStatus('ok')
      setForm(prev => fillFromVeiculo(veiculoPorChassi, cliente, HOJE, prev))
    })()
    return () => { cancelled = true }
  }, [modalOpen, form.chassi, form.veiculoId, form.nome, veiculoPorChassi, resolverClienteDoVeiculo, HOJE])

  const fecharModal = useCallback(() => {
    setModalOpen(false)
    setChassiStatus(null)
    autofillLockRef.current = false
  }, [])

  const openCreate = useCallback(() => {
    setEditing(null)
    setChassiStatus(null)
    setForm(emptyForm(HOJE))
    setModalOpen(true)
  }, [HOJE])

  const openAgendarPronto = useCallback(async (v) => {
    setEditing(null)
    const cliente = await resolverClienteDoVeiculo(v)
    autofillLockRef.current = true
    setForm(fillFromVeiculo(v, cliente, HOJE))
    setChassiStatus(v.status === 'Entregue' ? 'entregue' : 'ok')
    setModalOpen(true)
    queueMicrotask(() => { autofillLockRef.current = false })
  }, [resolverClienteDoVeiculo, HOJE])

  const openEdit = useCallback((c) => {
    setEditing(c.id)
    setChassiStatus(null)
    setForm({
      nome: c.nome || '',
      telefone: c.telefone || '',
      data: c.data || HOJE,
      hora: c.hora || '',
      local: c.local || '',
      chassi: c.chassi || '',
      clienteId: c.clienteId || '',
      veiculoId: c.veiculoId || '',
      servicos: c.servicos || '',
      dataFaturamento: c.dataFaturamento || '',
      status: c.status || 'pendente',
    })
    setModalOpen(true)
  }, [HOJE])

  const remove = useCallback(async (id) => {
    const alvo = agenda.find(a => a.id === id)
    setConfirmDelete(null)
    if (alvo) {
      logAction({
        tipo: 'agenda',
        acao: 'excluir',
        recurso: 'Compromisso',
        recursoId: id,
        antes: alvo,
        detalhes: `Compromisso "${alvo.nome}" (${alvo.data}) excluído`,
      })
    }
    const { error } = await agendaService.excluir(id)
    if (error) {
      toast.error(formatError(error, "Falha ao excluir compromisso."))
      return
    }
    setAgenda(prev => prev.filter(a => a.id !== id))
    toast.success("Compromisso excluído.")
  }, [agenda, logAction, toast])

  const abrirConclusao = useCallback(async ({ veiculo, cliente, compromisso }) => {
    if (!veiculo?.id) {
      toast.error("Vincule um veículo para concluir a entrega.")
      return
    }
    const { data, error } = await entregasService.garantirParaVeiculo({
      veiculoId: veiculo.id,
      clienteId: cliente?.id || compromisso?.clienteId || veiculo.clienteId,
      motoristaId: user.id,
      motorista: user.nome,
      placa: veiculo.placa,
      destino: compromisso?.local || cliente?.estado,
      previsao: compromisso?.data || HOJE,
    })
    if (error || !data) {
      toast.error(formatError(error, "Não foi possível iniciar a entrega. Rode o SQL do perfil entregador no Supabase."))
      return
    }
    setConclusao({
      entrega: data,
      veiculo,
      cliente,
      agendaId: compromisso?.id || null,
    })
  }, [user, HOJE, toast])

  const abrirConclusaoCompromisso = useCallback((c) => {
    const veiculo = veiculosById.get(c.veiculoId)
    const cliente = clienteDoVeiculo(veiculo, clientes) || clientesById.get(c.clienteId)
    return abrirConclusao({ veiculo, cliente, compromisso: c })
  }, [veiculos, clientes, abrirConclusao])

  const abrirConclusaoPronto = useCallback((v) => {
    const cliente = clienteDoVeiculo(v, clientes)
    const compromisso = agenda.find(a => a.veiculoId === v.id && a.status === 'pendente')
    return abrirConclusao({ veiculo: v, cliente, compromisso })
  }, [clientes, agenda, abrirConclusao])

  const onEntregaConcluida = useCallback(async () => {
    const agendaId = conclusao?.agendaId
    const veiculoId = conclusao?.veiculo?.id
    setConclusao(null)
    if (agendaId) {
      const { data } = await agendaService.concluir(agendaId)
      if (data) setAgenda(prev => prev.map(a => a.id === agendaId ? toCamel(data) : a))
    } else if (veiculoId) {
      const pendente = agenda.find(a => a.veiculoId === veiculoId && a.status === 'pendente')
      if (pendente) {
        const { data } = await agendaService.concluir(pendente.id)
        if (data) setAgenda(prev => prev.map(a => a.id === pendente.id ? toCamel(data) : a))
      }
    }
    if (veiculoId) {
      setVeiculos(prev => prev.map(v => v.id === veiculoId ? { ...v, status: 'Entregue', dataEntrega: HOJE } : v))
    }
  }, [conclusao, agenda, HOJE])

  const toggleStatus = useCallback(async (c) => {
    if (c.status !== 'concluido' && c.veiculoId) {
      abrirConclusaoCompromisso(c)
      return
    }
    const novo = c.status === 'concluido' ? 'pendente' : 'concluido'
    setAgenda(prev => prev.map(a => a.id === c.id ? { ...a, status: novo } : a))
    logAction({
      tipo: 'agenda',
      acao: novo === 'concluido' ? 'concluir' : 'reabrir',
      recurso: 'Compromisso',
      recursoId: c.id,
      antes: { status: c.status },
      depois: { status: novo },
      detalhes: `Compromisso "${c.nome}" marcado como ${novo}`,
    })
    const { data, error } = novo === 'concluido'
      ? await agendaService.concluir(c.id)
      : await agendaService.atualizar(c.id, { status: novo })
    if (error) {
      toast.error(formatError(error, "Falha ao atualizar status do compromisso."))
      setAgenda(prev => prev.map(a => a.id === c.id ? { ...a, status: c.status } : a))
    } else if (data) {
      setAgenda(prev => prev.map(a => a.id === c.id ? toCamel(data) : a))
    }
  }, [logAction, toast, abrirConclusaoCompromisso])

  const save = useCallback(async (e) => {
    e.preventDefault()
    const safe = sanitizeForm(form, 250)
    safe.nome = sanitizeString(form.nome, 120)
    safe.chassi = sanitizeString(form.chassi, 32).toUpperCase()
    safe.clienteId = form.clienteId || null
    safe.veiculoId = form.veiculoId || null

    const veiculoAlvo = safe.veiculoId ? veiculos.find(v => v.id === safe.veiculoId) : null
    if (veiculoAlvo?.status === 'Entregue') {
      logAction({
        tipo: "veículo",
        acao: 'tentativa_bloqueada',
        recurso: "Veículo",
        recursoId: veiculoAlvo.id,
        detalhes: `Tentativa de criar agendamento para veículo já entregue (${veiculoAlvo.modelo}) via Entregas & Agenda`,
      })
      toast.error("Este veículo já foi entregue e não pode ser agendado.")
      return
    }

    if (safe.chassi) {
      const porChassi = veiculos.find(v => (v.chassi || '').toUpperCase() === safe.chassi.toUpperCase())
      if (porChassi?.status === 'Entregue') {
        toast.error(`Veículo ${porChassi.modelo} (${porChassi.placa}) já foi entregue e não pode ser agendado.`)
        return
      }
    }

    if (safe.clienteId && !safe.veiculoId && !safe.chassi) {
      const veiculosDoCliente = veiculos.filter(v => v.clienteId === safe.clienteId)
      const todosEntregues = veiculosDoCliente.length > 0 && veiculosDoCliente.every(v => v.status === 'Entregue')
      if (todosEntregues) {
        toast.error("Este cliente já recebeu todos os veículos. Não há nada para agendar.")
        return
      }
    }

    if (safe.veiculoId) {
      const jaAgendado = agenda.some(a => a.status === 'pendente' && a.veiculoId === safe.veiculoId && a.id !== editing)
      if (jaAgendado) {
        toast.error("Este veículo já possui agendamento ativo. Edite o existente ou use \"Solicitar alteração\".")
        return
      }
    }

    if (editing) {
      const antes = agenda.find(a => a.id === editing)
      const { data, error } = await agendaService.atualizar(editing, {
        ...safe,
        entregadorId: user.id,
      })
      if (error) {
        toast.error(formatError(error, "Falha ao atualizar compromisso."))
        return
      }
      if (data) setAgenda(prev => prev.map(a => a.id === editing ? toCamel(data) : a))
      logAction({
        tipo: 'agenda',
        acao: 'editar',
        recurso: 'Compromisso',
        recursoId: editing,
        antes,
        depois: { ...safe, id: editing, entregadorId: user.id },
        detalhes: `Compromisso "${safe.nome}" editado`,
      })
      toast.success("Compromisso atualizado.")
    } else {
      const { data, error } = await agendaService.criar({
        ...safe,
        entregadorId: user.id,
      })
      if (error) {
        toast.error(formatError(error, "Falha ao criar compromisso."))
        return
      }
      if (data) setAgenda(prev => [...prev, toCamel(data)])
      logAction({
        tipo: 'agenda',
        acao: 'criar',
        recurso: 'Compromisso',
        recursoId: data?.id,
        depois: { ...safe, id: data?.id, entregadorId: user.id },
        detalhes: `Entrega agendada: "${safe.nome}" em ${safe.data}${safe.hora ? " às " + safe.hora : ''}`,
      })
      toast.success("Entrega marcada na agenda.")
    }
    fecharModal()
  }, [editing, form, user, agenda, logAction, veiculos, toast, fecharModal])

  const onSolicitar = useCallback((c) => {
    setSolicitar({
      tipo: 'reagendar',
      chassi: c.chassi,
      veiculo: c.veiculoId ? veiculosById.get(c.veiculoId) : null,
      compromisso: c,
    })
  }, [veiculos])

  const entregadorAtual = profile ? { nome: profile.nome || user.email } : null

  return (
    <div className="relative space-y-5 tab-enter">
      {loading && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/60 dark:bg-black/40 backdrop-blur-sm rounded-xl">
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-byd-500" />
            <p className="text-xs">Atualizando</p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Entregas & Agenda</h2>
          <p className="text-sm text-slate-500 mt-1">
            Veículos prontos para agendar e seus compromissos de entrega
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <Plus size={18} /> Novo compromisso
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
            <Truck size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500">Prontos p/ agendar</p>
            <p className="text-2xl font-bold text-slate-800">{stats.prontosLivres}</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-byd-50 text-byd-600 flex items-center justify-center">
            <CalendarClock size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500">Agenda de hoje</p>
            <p className="text-2xl font-bold text-slate-800">{stats.hoje}</p>
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock size={20} />
          </div>
          <div>
            <p className="text-xs text-slate-500">Pendentes</p>
            <p className="text-2xl font-bold text-slate-800">{stats.pendentes}</p>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 flex items-start gap-2 text-xs text-violet-900">
        <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
        <span>
          Veículos com status <strong>Pronto</strong> aparecem à esquerda. Use <strong>Agendar</strong> para marcar na agenda ou o ícone verde para concluir a entrega (assinatura, checklist e fotos).
        </span>
      </div>

      <div className="grid grid-cols-1 2xl:grid-cols-4 gap-5 items-start">
        {}
        <div className="2xl:col-span-1 card overflow-hidden flex flex-col min-h-[320px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                <Truck size={16} className="text-violet-600" />
                Veículos prontos
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">Disponíveis para marcar na agenda</p>
            </div>
            <StatusBadge status="Pronto" />
          </div>
          <div className="p-3 border-b border-slate-100">
            <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
              <Search size={14} className="text-slate-400 flex-shrink-0" />
              <input
                type="text"
                placeholder="Buscar modelo, placa, cliente"
                value={searchProntos}
                onChange={e => setSearchProntos(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm w-full"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[420px] divide-y divide-slate-100">
            {prontos.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Car size={32} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-700">Nenhum veículo pronto</p>
                <p className="text-xs text-slate-500 mt-1">Quando o operador marcar como Pronto, aparece aqui.</p>
              </div>
            ) : (
              prontos.map(v => (
                <ProntoRow
                  key={v.id}
                  v={v}
                  cliente={clienteDoVeiculo(v, clientes)}
                  jaAgendado={idsAgendadosPendentes.has(v.id)}
                  onAgendar={openAgendarPronto}
                  onEntregar={abrirConclusaoPronto}
                />
              ))
            )}
          </div>
        </div>

        {}
        <div className="2xl:col-span-3 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex bg-slate-100 rounded-lg p-1 w-fit">
              <button
                onClick={() => setAgendaView('dia')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${agendaView === 'dia' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}
              >
                Agenda do dia
              </button>
              <button
                onClick={() => setAgendaView('todos')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${agendaView === 'todos' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}
              >
                Toda a agenda
              </button>
            </div>
            <p className="text-xs text-slate-500 capitalize">
              {agendaView === 'dia' ? HOJE_LABEL : `${lista.length} compromisso(s)`}
            </p>
          </div>

          {agendaView === 'todos' && (
            <div className="card p-3 flex flex-col sm:flex-row gap-3">
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex-1 min-w-0">
                <Search size={16} className="text-slate-400 flex-shrink-0" />
                <input
                  type="text"
                  placeholder="Buscar por nome, telefone, local ou chassi"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="bg-transparent border-0 outline-none text-sm w-full"
                />
              </div>
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg sm:w-48">
                <Filter size={16} className="text-slate-400 flex-shrink-0" />
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="bg-transparent border-0 outline-none text-sm w-full cursor-pointer">
                  <option value="all">Todos</option>
                  <option value="pendente">Pendentes</option>
                  <option value="concluido">Concluídos</option>
                </select>
              </div>
            </div>
          )}

          {lista.length === 0 ? (
            <div className="card p-12 text-center">
              <Calendar size={40} className="mx-auto text-slate-300 mb-3" />
              <p className="text-lg font-medium text-slate-700">
                {agendaView === 'dia' ? "Nada agendado para hoje" : "Agenda vazia"}
              </p>
              <p className="text-sm text-slate-500 mt-1 mb-4">
                {stats.prontosLivres > 0
                  ? "Escolha um veículo pronto à esquerda e clique em Agendar."
                  : "Adicione um compromisso ou aguarde veículos prontos."}
              </p>
              <button onClick={openCreate} className="btn-primary">
                <Plus size={16} /> Novo compromisso
              </button>
            </div>
          ) : (
            <KanbanBoard label="Agenda por etapa" items={lista} columns={AGENDA_COLUMNS} getColumn={getAgendaStage} renderCard={c => (
<><CompromissoCard
                  key={c.id}
                  c={c}
                  hoje={HOJE}
                  cliente={clientesById.get(veiculosById.get(c.veiculoId)?.clienteId) || veiculosById.get(c.veiculoId)?.cliente || clientesById.get(c.clienteId)}
                  veiculo={veiculosById.get(c.veiculoId)}
                  entregador={c.entregadorId === user.id ? entregadorAtual : null}
                  onEdit={openEdit}
                  onDelete={setConfirmDelete}
                  onToggle={toggleStatus}
                  onSolicitar={onSolicitar}
                  onEntregar={abrirConclusaoCompromisso}
                  isHojeView={agendaView === 'dia'}
                />
 <div className="px-3 pb-2"><button className="btn-ghost text-xs" onClick={()=>setHistoryItem(c)}>Histórico e horários</button>
 {c.expectedCompletion && <p className="text-xs text-slate-500">Conclusão prevista: {new Date(c.expectedCompletion).toLocaleString('pt-BR')}</p>}
 {c.concluidoEm && <p className="text-xs text-slate-500">Concluído em: {new Date(c.concluidoEm).toLocaleString('pt-BR')}</p>}
 </div></>)} />
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={fecharModal}
        title={editing ? "Editar compromisso" : "Marcar entrega na agenda"}
        size="md"
      >
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Veículo *</label>
            <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
              <Car size={16} className="text-slate-400 flex-shrink-0" />
              <select
                value={form.veiculoId || ''}
                onChange={(e) => aplicarVeiculo(e.target.value, { resetDatas: !editing })}
                className="bg-transparent border-0 outline-none text-sm w-full"
                required={!editing}
              >
                <option value="">Selecione um veículo pronto</option>
                {veiculosParaSelect.map((v) => {
                  const cli = clienteDoVeiculo(v, clientes)
                  return (
                    <option key={v.id} value={v.id}>
                      {labelVeiculo(v)}{cli?.nome ? `  ${cli.nome}` : ''}
                    </option>
                  )
                })}
              </select>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Ao escolher o carro, chassi, cliente, telefone e local são preenchidos automaticamente.
            </p>
          </div>

          {veiculoSelecionado && (
            <div className={`rounded-lg border p-3 text-xs space-y-1.5 ${
              veiculoBloqueadoEntregue
                ? "border-red-200 bg-red-50 text-red-900"
                : form.clienteId
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
            }`}>
              <p className="font-semibold flex items-center gap-1.5">
                <Car size={13} />
                {veiculoSelecionado.modelo || "Veículo"}
                {veiculoSelecionado.status && (
                  <span className="ml-1 font-normal opacity-80"> {veiculoSelecionado.status}</span>
                )}
              </p>
              <p>
                {[veiculoSelecionado.placa && `Placa ${veiculoSelecionado.placa}`,
                  veiculoSelecionado.cor,
                  veiculoSelecionado.ano && `Ano ${veiculoSelecionado.ano}`,
                  veiculoSelecionado.vendedor && `Vendedor ${veiculoSelecionado.vendedor}`,
                ].filter(Boolean).join("  ") || ''}
              </p>
              {veiculoSelecionado.chassi && (
                <p className="font-mono text-[11px]">Chassi {veiculoSelecionado.chassi}</p>
              )}
              {form.nome ? (
                <p className="flex items-center gap-1.5 pt-0.5">
                  <UserIcon size={12} className="flex-shrink-0" />
                  Cliente: <strong>{form.nome}</strong>
                  {form.telefone ? `  ${form.telefone}` : ''}
                </p>
              ) : (
                <p className="flex items-start gap-1 pt-0.5">
                  <AlertCircle size={12} className="mt-0.5 flex-shrink-0" />
                  Este chassi ainda não tem cliente vinculado. Peça ao supervisor/operador para editar o veículo e ligar o cliente.
                </p>
              )}
              {veiculoBloqueadoEntregue && (
                <p className="flex items-start gap-1 pt-1">
                  <AlertCircle size={12} className="mt-0.5 flex-shrink-0" />
                  Este veículo já foi entregue e não pode ser agendado.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Chassi</label>
            <div className={`flex items-center gap-2 px-3 py-2.5 border rounded-lg focus-within:ring-2 transition-all ${
              veiculoBloqueadoEntregue
                ? "bg-red-50 border-red-200 focus-within:ring-red-300"
                : "bg-slate-50 border-slate-200 focus-within:ring-byd-300"
            }`}>
              <Hash size={16} className={veiculoBloqueadoEntregue ? 'text-red-400' : 'text-slate-400'} />
              <input
                value={form.chassi}
                onChange={e => setForm(prev => ({ ...prev, chassi: e.target.value.toUpperCase() }))}
                className="bg-transparent border-0 outline-none text-sm w-full font-mono"
                placeholder="9BWXX12345A100007"
                maxLength={32}
              />
              {chassiStatus === 'ok' && (
                <span className="badge bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] flex-shrink-0">
                  Encontrado
                </span>
              )}
              {chassiStatus === 'entregue' && (
                <span className="badge bg-red-100 text-red-700 border border-red-200 text-[10px] flex-shrink-0">
                  Já entregue
                </span>
              )}
            </div>
            {chassiStatus === 'not-found' && form.chassi && (
              <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
                <AlertCircle size={12} /> Nenhum veículo com esse chassi. Selecione na lista acima.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nome *</label>
              <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
                <UserIcon size={16} className="text-slate-400" />
                <input
                  required
                  value={form.nome}
                  onChange={e => setForm({ ...form, nome: e.target.value })}
                  className="bg-transparent border-0 outline-none text-sm w-full"
                  placeholder="Nome do cliente"
                  maxLength={120}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Telefone</label>
              <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
                <Phone size={16} className="text-slate-400" />
                <input
                  value={form.telefone}
                  onChange={e => setForm({ ...form, telefone: maskPhone(e.target.value) })}
                  className="bg-transparent border-0 outline-none text-sm w-full"
                  placeholder="(00) 00000-0000"
                  maxLength={15}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Data *</label>
              <input type="date" required value={form.data} onChange={e => setForm({ ...form, data: e.target.value })} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Hora</label>
              <input type="time" value={form.hora} onChange={e => setForm({ ...form, hora: e.target.value })} className="input" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Data de Faturamento</label>
            <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
              <CalendarClock size={16} className="text-slate-400" />
              <input
                type="date"
                value={form.dataFaturamento}
                onChange={e => setForm({ ...form, dataFaturamento: e.target.value })}
                className="bg-transparent border-0 outline-none text-sm w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Local</label>
            <div className="flex items-center gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
              <MapPin size={16} className="text-slate-400" />
              <input value={form.local} onChange={e => setForm({ ...form, local: e.target.value })} className="bg-transparent border-0 outline-none text-sm w-full" placeholder="Endereço ou ponto de referência" maxLength={150} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Serviços</label>
            <div className="flex items-start gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus-within:ring-2 focus-within:ring-byd-300 transition-all">
              <ClipboardList size={16} className="text-slate-400 mt-0.5" />
              <textarea
                value={form.servicos}
                onChange={e => setForm({ ...form, servicos: e.target.value })}
                className="bg-transparent border-0 outline-none text-sm w-full resize-none"
                placeholder="Ex.: revisão pré-entrega, troca de película"
                rows={2}
                maxLength={400}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Status</label>
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="input">
              <option value="pendente">Pendente</option>
              <option value="concluido">Concluído</option>
            </select>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={fecharModal} className="btn-secondary">Cancelar</button>
            <button
              type="submit"
              className="btn-primary"
              disabled={veiculoBloqueadoEntregue || (!editing && !form.veiculoId && !form.chassi)}
            >
              {editing ? 'Salvar' : "Agendar entrega"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Excluir compromisso" size="sm">
        <p className="text-sm text-slate-600 mb-4">
          Tem certeza que deseja excluir o compromisso de <strong className="text-slate-800">{confirmDelete?.nome}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirmDelete(null)} className="btn-secondary">Cancelar</button>
          <button onClick={() => remove(confirmDelete.id)} className="btn-danger">Excluir</button>
        </div>
      </Modal>

      <SolicitacaoModal
        open={!!solicitar}
        onClose={() => setSolicitar(null)}
        contexto={solicitar}
        onSubmit={(payload) => {
          addSolicitacao(payload)
          setSolicitar(null)
        }}
      />

      <ConclusaoEntregaModal
        open={!!conclusao}
        onClose={() => setConclusao(null)}
        entrega={conclusao?.entrega}
        veiculo={conclusao?.veiculo}
        cliente={conclusao?.cliente}
        userId={user.id}
        onConcluido={onEntregaConcluida}
      />
      {historyItem && <Suspense fallback={<p role="status">Carregando histórico…</p>}><OperationalPanel entityType="agenda" entityId={historyItem.id} onClose={()=>setHistoryItem(null)}/></Suspense>}
    </div>
  )
}
