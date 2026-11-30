import { lazy, Suspense } from 'react'
import { useDeferredValue } from 'react'
import KanbanBoard from '../components/KanbanBoard'
import { AGENDA_COLUMNS, agendaStage } from '../utils/kanban'
import { memo, useState, useMemo, useCallback, useEffect } from 'react'
import { Calendar, Plus, Pencil, Trash2, Search, Filter, Clock, MapPin, CheckCircle2, CalendarClock, AlertCircle, Phone, Hash, User as UserIcon, Car, UserCheck, MessageSquarePlus, Loader2, FileText, ClipboardList } from 'lucide-react'
import Modal from '../components/Modal'
import SolicitacaoModal from '../components/SolicitacaoModal'
import { sanitizeString, sanitizeForm } from '../utils/sanitize'
import { useSistema } from '../context/SistemaContext'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import * as agendaService from '../services/agenda'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import { toCamel } from '../services/_base'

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

const CompromissoCard = memo(function CompromissoCard({ c, hoje, cliente, veiculo, entregador, entrega, onEdit, onDelete, onToggle, onSolicitar, isHojeView }) {
  const isHoje = c.data === hoje
  const isDone = c.status === 'concluido'
  const dataFaturamento = c.dataFaturamento || entrega?.faturadoEm || entrega?.dataFaturamento || veiculo?.dataFaturamento
  const servicos = entrega?.servicos || c.servicos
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
          <span className={isHoje ? "font-medium text-byd-600" : ''}>
            {c.hora || ''}
          </span>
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
      </div>
    </div>
  )
})

function maskPhone(v) {
  v = String(v || '').replace(/\D/g, '').slice(0, 11)
  if (v.length <= 10) return v.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, '$1-$2')
  return v.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, '$1-$2')
}

export default function Agenda({ user, onNavigateCliente }) {
  const { logAction, addSolicitacao } = useSistema()
  const toast = useToast()
  const { profile } = useAuth()
  const [agenda, setAgenda] = useState([])
  const [historyItem,setHistoryItem]=useState(null)
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('pessoal')                     
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [filterStatus, setFilterStatus] = useState('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm(''))
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [solicitar, setSolicitar] = useState(null)
  const [chassiStatus, setChassiStatus] = useState(null)                                          

  const HOJE = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const HOJE_LABEL = useMemo(
    () => new Date(HOJE + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }),
    [HOJE]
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
        console.error("[agenda] listar:", aRes.error)
      } else {
        setAgenda((aRes.data || []).map(toCamel))
      }
      if (vRes.error) {
        console.error("[agenda] veiculos listar:", vRes.error)
      } else {
        setVeiculos((vRes.data || []).map(toCamel))
      }
      if (cRes.error) {
        console.error("[agenda] clientes listar:", cRes.error)
      } else {
        setClientes((cRes.data || []).map(r => ({ ...r, cpf: r.cpfCnpj || r.cpf })))
      }
    } catch (err) {


      console.error("[agenda] carregar falhou:", err)
    } finally {
      setLoading(false)
    }



  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const meus = useMemo(() =>
    agenda.filter(a => a.entregadorId === user.id),
  [agenda, user])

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

  const agendaDoDia = useMemo(() =>
    filtrados.filter(c => c.data === HOJE),
  [filtrados, HOJE])

  const lista = view === 'dia' ? agendaDoDia : filtrados



  const veiculoPorChassi = useMemo(() => {
    const chassi = (form.chassi || '').trim().toUpperCase()
    if (!chassi) return null
    return veiculos.find(v => (v.chassi || '').toUpperCase() === chassi) || null
  }, [form.chassi, veiculos])


  const veiculoBloqueadoEntregue = veiculoPorChassi?.status === 'Entregue'

  useEffect(() => {
    if (!veiculoPorChassi) { setChassiStatus(null); return }
    if (veiculoBloqueadoEntregue) {

      setChassiStatus('entregue')
      return
    }
    setChassiStatus('ok')
    setForm(prev => {


      const cliente = clientes.find(c => c.id === veiculoPorChassi.clienteId)
      const novo = { ...prev }
      novo.veiculoId = veiculoPorChassi.id
      novo.clienteId = veiculoPorChassi.clienteId || ''
      if (cliente) {
        novo.nome = cliente.nome || prev.nome
        novo.telefone = cliente.telefone || prev.telefone || ''
        if (!prev.local && cliente.estado) novo.local = `${cliente.estado}`
      }
      return novo
    })
  }, [veiculoPorChassi, veiculoBloqueadoEntregue, clientes])

  const onChassiChange = (v) => {
    setForm(prev => ({ ...prev, chassi: v.toUpperCase() }))
  }

  const openCreate = useCallback(() => {
    setEditing(null)
    setForm(emptyForm(HOJE))
    setChassiStatus(null)
    setModalOpen(true)
  }, [HOJE])
  const openEdit = useCallback((c) => {
    setEditing(c.id)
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
    setChassiStatus(null)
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
      toast.error("Falha ao excluir compromisso.")
      return
    }
    setAgenda(prev => prev.filter(a => a.id !== id))
    toast.success("Compromisso excluído.")
  }, [agenda, logAction, toast])
  const toggleStatus = useCallback(async (c) => {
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
      toast.error("Falha ao atualizar status do compromisso.")

      setAgenda(prev => prev.map(a => a.id === c.id ? { ...a, status: c.status } : a))
    } else if (data) {
      setAgenda(prev => prev.map(a => a.id === c.id ? toCamel(data) : a))
    }
  }, [logAction, toast])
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
        detalhes: `Tentativa de criar agendamento para veículo já entregue (${veiculoAlvo.modelo}) via Agenda`,
      })
      toast.error("Este veículo já foi entregue e não pode ser agendado.")
      return
    }



    if (safe.chassi) {
      const porChassi = veiculos.find(v => (v.chassi || '').toUpperCase() === safe.chassi.toUpperCase())
      if (porChassi?.status === 'Entregue') {
        logAction({
          tipo: "veículo",
          acao: 'tentativa_bloqueada',
          recurso: "Veículo",
          recursoId: porChassi.id,
          detalhes: `Tentativa de criar agendamento por chassi para veículo já entregue (${porChassi.modelo})`,
        })
        toast.error(`Veículo ${porChassi.modelo} (${porChassi.placa}) já foi entregue e não pode ser agendado.`)
        return
      }
    }



    if (safe.clienteId && !safe.veiculoId && !safe.chassi) {
      const veiculosDoCliente = veiculos.filter(v => v.clienteId === safe.clienteId)
      const todosEntregues = veiculosDoCliente.length > 0 && veiculosDoCliente.every(v => v.status === 'Entregue')
      if (todosEntregues) {
        logAction({
          tipo: "veículo",
          acao: 'tentativa_bloqueada',
          recurso: 'Cliente',
          recursoId: safe.clienteId,
          detalhes: `Tentativa de agendar para cliente sem veículos pendentes — todos já entregues`,
        })
        toast.error("Este cliente já recebeu todos os veículos. Não há nada para agendar.")
        return
      }
    }

    if (safe.veiculoId) {
      const jaAgendado = agenda.some(a => a.status === 'pendente' && a.veiculoId === safe.veiculoId && a.id !== editing)
      if (jaAgendado) {
        logAction({
          tipo: 'agenda',
          acao: 'tentativa_bloqueada',
          recurso: 'Compromisso',
          recursoId: safe.veiculoId,
          detalhes: `Tentativa de criar agendamento duplicado para veículo com agendamento ativo`,
        })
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
        toast.error("Falha ao atualizar compromisso.")
        return
      }
      if (data) {
        setAgenda(prev => prev.map(a => a.id === editing ? toCamel(data) : a))
      }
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
        criadoEm: HOJE,
      })
      if (error) {
        toast.error("Falha ao criar compromisso.")
        return
      }
      if (data) {
        setAgenda(prev => [...prev, toCamel(data)])
      }
      logAction({
        tipo: 'agenda',
        acao: 'criar',
        recurso: 'Compromisso',
        recursoId: data?.id,
        depois: { ...safe, id: data?.id, entregadorId: user.id },
        detalhes: `Compromisso "${safe.nome}" criado para ${safe.data}${safe.hora ? " às " + safe.hora : ''}`,
      })
      toast.success("Compromisso criado.")
    }
    setModalOpen(false)
  }, [editing, form, user, agenda, logAction, veiculos, HOJE, toast])

  const onSolicitar = useCallback((c) => {
    setSolicitar({
      tipo: 'reagendar',
      chassi: c.chassi,
      veiculo: c.veiculoId ? veiculosById.get(c.veiculoId) : null,
      compromisso: c,
    })
  }, [veiculos])

  const contador = (label, qty, color) => (
    <div className="card p-4 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center`}>
        <CalendarClock size={20} />
      </div>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-2xl font-bold text-slate-800">{qty}</p>
      </div>
    </div>
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando agenda</p>
        </div>
      </div>
    )
  }

  const entregadorAtual = profile ? { nome: profile.nome || user.email } : null

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Agenda</h2>
          <p className="text-sm text-slate-500 mt-1">
            {view === 'dia' ? `${HOJE_LABEL}` : `${lista.length} compromisso(s) cadastrado(s)`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-slate-100 rounded-lg p-1">
            <button onClick={() => setView('pessoal')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${view === 'pessoal' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}>
              Minha agenda
            </button>
            <button onClick={() => setView('dia')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${view === 'dia' ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'}`}>
              Agenda do dia
            </button>
          </div>
          <button onClick={openCreate} className="btn-primary">
            <Plus size={18} /> Novo
          </button>
        </div>
      </div>

      {view === 'pessoal' && (
        <div className="rounded-lg border border-byd-200 bg-byd-50 p-3 flex items-start gap-2 text-xs text-byd-800">
          <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
          <span>
            <strong>Sincronização automática:</strong> Compromissos criados com a data de hoje aparecem simultaneamente na aba "Agenda do dia".
            Use o <strong>Chassi</strong> no formulário para preencher automaticamente o cliente e o veículo.
          </span>
        </div>
      )}

      {view === 'pessoal' && (
        <div className="grid grid-cols-3 gap-3">
          {contador('Total', meus.length, "bg-slate-100 text-slate-600")}
          {contador('Pendentes', meus.filter(c => c.status === 'pendente').length, "bg-amber-50 text-amber-600")}
          {contador('Hoje', agendaDoDia.length, "bg-byd-50 text-byd-600")}
        </div>
      )}

      {view === 'pessoal' && (
        <div className="card p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex-1 min-w-0">
            <Search size={16} className="text-slate-400 flex-shrink-0" />
            <input type="text" placeholder="Buscar por nome, telefone, local ou chassi..." value={search} onChange={e => setSearch(e.target.value)} className="bg-transparent border-0 outline-none text-sm w-full" />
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
            {view === 'dia' ? "Nada agendado para hoje" : "Agenda vazia"}
          </p>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            {view === 'dia' ? "Aproveite o dia livre!" : "Adicione seu primeiro compromisso."}
          </p>
          {view === 'pessoal' && (
            <button onClick={openCreate} className="btn-primary">
              <Plus size={16} /> Adicionar compromisso
            </button>
          )}
        </div>
      ) : (
        <KanbanBoard label="Agenda por etapa" items={lista} columns={AGENDA_COLUMNS} getColumn={getAgendaStage} renderCard={c => (
<><CompromissoCard
              key={c.id}
              c={c}
              hoje={HOJE}
              cliente={clientesById.get(c.clienteId)}
              veiculo={veiculosById.get(c.veiculoId)}
              entrega={null}
              entregador={c.entregadorId === user.id ? entregadorAtual : null}
              onEdit={openEdit}
              onDelete={setConfirmDelete}
              onToggle={toggleStatus}
              onSolicitar={onSolicitar}
              isHojeView={view === 'dia'}
            />
 <div className="px-3 pb-2"><button className="btn-ghost text-xs" onClick={()=>setHistoryItem(c)}>Histórico e horários</button>
 {c.expectedCompletion && <p className="text-xs text-slate-500">Conclusão prevista: {new Date(c.expectedCompletion).toLocaleString('pt-BR')}</p>}
 {c.concluidoEm && <p className="text-xs text-slate-500">Concluído em: {new Date(c.concluidoEm).toLocaleString('pt-BR')}</p>}
 </div></>)} />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Editar compromisso" : "Novo compromisso"} size="md">
        <form onSubmit={save} className="space-y-4">
          {}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Chassi (preenchimento automático)</label>
            <div className={`flex items-center gap-2 px-3 py-2.5 border rounded-lg focus-within:ring-2 transition-all ${
              veiculoBloqueadoEntregue
                ? "bg-red-50 border-red-200 focus-within:ring-red-300"
                : "bg-slate-50 border-slate-200 focus-within:ring-byd-300"
            }`}>
              <Hash size={16} className={veiculoBloqueadoEntregue ? 'text-red-400' : 'text-slate-400'} />
              <input
                value={form.chassi}
                onChange={e => onChassiChange(e.target.value)}
                className="bg-transparent border-0 outline-none text-sm w-full font-mono"
                placeholder="9BWXX12345A100007"
                maxLength={32}
              />
              {veiculoPorChassi && !veiculoBloqueadoEntregue && (
                <span className="badge bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] flex-shrink-0">
                  Encontrado
                </span>
              )}
              {veiculoBloqueadoEntregue && (
                <span className="badge bg-red-100 text-red-700 border border-red-200 text-[10px] flex-shrink-0">
                  Já entregue
                </span>
              )}
            </div>
            {veiculoBloqueadoEntregue && (
              <p className="text-xs text-red-700 mt-1.5 flex items-start gap-1">
                <AlertCircle size={12} className="mt-0.5 flex-shrink-0" />
                Este veículo <strong className="mx-0.5">{veiculoPorChassi.modelo}</strong>
                (placa {veiculoPorChassi.placa}) já foi entregue e não pode ser agendado.
                Se precisar reverter, solicite ao gestor.
              </p>
            )}
            {form.chassi && !veiculoPorChassi && (
              <p className="text-xs text-amber-600 mt-1.5 flex items-center gap-1">
                <AlertCircle size={12} /> Nenhum veículo com esse chassi. Preencha manualmente.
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
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Telefone (opcional)</label>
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
                title="Data em que o veículo foi faturado"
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
                placeholder="Ex.: revisão pré-entrega, troca de película, instalação de acessórios"
                rows={2}
                maxLength={400}
              />
            </div>
          </div>

          {}
          {veiculoPorChassi && (
            <div className={`rounded-lg border p-3 text-xs ${
              veiculoBloqueadoEntregue
                ? "border-red-200 bg-red-50"
                : "border-emerald-200 bg-emerald-50"
            }`}>
              <p className={`font-semibold mb-1.5 flex items-center gap-1.5 ${
                veiculoBloqueadoEntregue ? 'text-red-900' : 'text-emerald-900'
              }`}>
                <Car size={13} /> Veículo detectado
              </p>
              <p className={veiculoBloqueadoEntregue ? 'text-red-800' : 'text-emerald-800'}>
                <strong>{veiculoPorChassi.modelo}</strong>  {veiculoPorChassi.cor}  {veiculoPorChassi.ano}
              </p>
              <p className={`mt-1 ${veiculoBloqueadoEntregue ? 'text-red-700' : 'text-emerald-700'}`}>
                Placa: {veiculoPorChassi.placa}  Status: {veiculoPorChassi.status}
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Status</label>
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="input">
              <option value="pendente">Pendente</option>
              <option value="concluido">Concluído</option>
            </select>
          </div>

          {form.data === HOJE && !editing && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-800">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>Como a data é hoje, este compromisso será adicionado automaticamente à <strong>Agenda do dia</strong>.</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button
              type="submit"
              disabled={veiculoBloqueadoEntregue}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              title={veiculoBloqueadoEntregue ? "Veículo já entregue — não pode ser agendado" : ''}
            >
              {editing ? 'Salvar' : 'Adicionar'}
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
      {historyItem && <Suspense fallback={<p role="status">Carregando histórico…</p>}><OperationalPanel entityType="agenda" entityId={historyItem.id} onClose={()=>setHistoryItem(null)}/></Suspense>}
    </div>
  )
}
