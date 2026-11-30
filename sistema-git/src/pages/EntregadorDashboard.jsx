import { memo, useMemo, useEffect, useState, useCallback } from 'react'
import { Truck, CheckCircle2, Calendar, Car, Clock, Users, Plus, ArrowRight, MapPin, Loader2 } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import ConclusaoEntregaModal from '../components/ConclusaoEntregaModal'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import * as entregasService from '../services/entregas'
import * as agendaService from '../services/agenda'
import { toCamel, formatError } from '../services/_base'
import { useVeiculosRealtime } from '../hooks/useVeiculosRealtime'

const KpiCard = memo(function KpiCard({ icon: Icon, label, value, hint, color = 'byd', onClick }) {
  const colorMap = {
    byd: "bg-byd-50 text-byd-600",
    green: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    violet: "bg-violet-50 text-violet-600",
  }
  return (
    <button
      onClick={onClick}
      className="card p-5 hover:shadow-md transition-all w-full text-left active:scale-[0.98]"
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-800">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${colorMap[color]}`}>
          <Icon size={22} />
        </div>
      </div>
    </button>
  )
})

const EntregaRow = memo(function EntregaRow({ item, veiculo, cliente, onMark }) {
  const titulo = veiculo?.modelo
    ? `${veiculo.modelo}${cliente?.nome ? `  ${cliente.nome.split(" ")[0]}` : ''}`
    : (item.nome || 'Compromisso')
  const destino = item.destino || item.local || item.nome
  return (
    <div className="flex items-center gap-3 py-3 px-5 hover:bg-slate-50 transition-colors">
      <div className="w-9 h-9 rounded-lg bg-violet-50 flex items-center justify-center flex-shrink-0">
        <Car size={16} className="text-violet-600" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-800 truncate">{titulo}</p>
        {destino && (
          <p className="text-xs text-slate-500 truncate flex items-center gap-1">
            <MapPin size={11} /> {destino}
          </p>
        )}
      </div>
      <button
        onClick={() => onMark(item)}
        className="btn-primary !px-3 !py-1.5 text-xs"
      >
        <CheckCircle2 size={14} /> Entregar
      </button>
    </div>
  )
})

export default function EntregadorDashboard({ user, onNavigate }) {
  const toast = useToast()
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [agenda, setAgenda] = useState([])
  const [loading, setLoading] = useState(true)
  const [conclusao, setConclusao] = useState(null)

  const HOJE = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const carregar = useCallback(async () => {
    setLoading(true)
    const [vRes, cRes, eRes, aRes] = await Promise.all([
      veiculosService.listar({ pageSize: 500 }),
      clientesService.listar({ pageSize: 500 }),
      entregasService.listar({ motoristaId: user.id, pageSize: 500 }),
      agendaService.listar({ entregadorId: user.id, pageSize: 500 }),
    ])
    if (vRes.error) console.error("[entregador-dash] veiculos:", vRes.error)
    else setVeiculos((vRes.data || []).map(toCamel))
    if (cRes.error) console.error("[entregador-dash] clientes:", cRes.error)
    else setClientes((cRes.data || []).map(r => ({ ...r, cpf: r.cpfCnpj || r.cpf })))
    if (eRes.error) console.error("[entregador-dash] entregas:", eRes.error)
    else setEntregas((eRes.data || []).map(toCamel))
    if (aRes.error) console.error("[entregador-dash] agenda:", aRes.error)
    else setAgenda((aRes.data || []).map(toCamel))
    setLoading(false)
  }, [user])

  useEffect(() => {
    carregar()
  }, [carregar])

  const onVeiculoRealtime = useCallback(({ type, row, old }) => {
    if (type === 'DELETE') {
      const id = old?.id
      if (id) setVeiculos(prev => prev.filter(v => v.id !== id))
      return
    }
    if (!row?.id) return
    setVeiculos(prev => {
      const idx = prev.findIndex(v => v.id === row.id)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], ...row }
        return next
      }
      if (row.status === 'Pronto') return [row, ...prev]
      return prev
    })
  }, [])

  useVeiculosRealtime(onVeiculoRealtime)

  const stats = useMemo(() => {
    const myEntregas = entregas.filter(e =>
      (e.motoristaId != null && e.motoristaId === user.id) ||
      (e.motorista && e.motorista === user.nome)
    )
    const prontos = veiculos.filter(v => v.status === 'Pronto').length
    const agendaHoje = agenda.filter(a => a.entregadorId === user.id && a.data === HOJE && a.status === 'pendente')
    const concluidas = myEntregas.filter(e => e.status === 'Entregue')
    const fromAgenda = agendaHoje.map(a => ({
      key: `a-${a.id}`,
      agendaId: a.id,
      veiculoId: a.veiculoId,
      clienteId: a.clienteId,
      destino: a.local || a.nome,
      nome: a.nome,
      local: a.local,
    }))
    const agendaVeiculoIds = new Set(fromAgenda.map(x => x.veiculoId).filter(Boolean))
    const fromEntregas = myEntregas
      .filter(e =>
        e.previsao === HOJE &&
        e.status !== 'Entregue' &&
        e.status !== 'Cancelado' &&
        !(e.veiculoId && agendaVeiculoIds.has(e.veiculoId))
      )
      .map(e => ({
        key: `e-${e.id}`,
        entrega: e,
        veiculoId: e.veiculoId,
        clienteId: e.clienteId,
        destino: e.destino,
        nome: e.destino,
      }))
    const listaPendentes = [...fromAgenda, ...fromEntregas].slice(0, 6)

    return {
      prontos,
      myHoje: agendaHoje.length + fromEntregas.length,
      concluidasHoje: concluidas.length,
      agendadosHoje: agendaHoje.length,
      listaPendentes,
    }
  }, [entregas, veiculos, agenda, user, HOJE])

  const abrirConclusao = useCallback(async (item) => {
    if (!item?.veiculoId) {
      toast.error("Vincule um veículo ao compromisso para concluir a entrega.")
      return
    }
    const veiculo = veiculos.find(v => v.id === item.veiculoId)
    const cliente = clientes.find(c => c.id === item.clienteId)
    let entrega = item.entrega
    if (!entrega?.id) {
      const { data, error } = await entregasService.garantirParaVeiculo({
        veiculoId: item.veiculoId,
        clienteId: item.clienteId || veiculo?.clienteId,
        motoristaId: user.id,
        motorista: user.nome,
        placa: veiculo?.placa,
        destino: item.destino || item.local,
        previsao: HOJE,
      })
      if (error || !data) {
        toast.error(formatError(error, "Não foi possível iniciar a entrega. Rode o SQL do perfil entregador no Supabase."))
        return
      }
      entrega = data
      setEntregas(prev => prev.some(x => x.id === entrega.id) ? prev : [...prev, entrega])
    }
    setConclusao({ entrega, veiculo, cliente, agendaId: item.agendaId || null })
  }, [veiculos, clientes, user, HOJE, toast])

  const onEntregaConcluida = useCallback(async () => {
    const agendaId = conclusao?.agendaId
    const veiculoId = conclusao?.entrega?.veiculoId || conclusao?.veiculo?.id
    const entregaId = conclusao?.entrega?.id
    setConclusao(null)
    if (agendaId) {
      const { data } = await agendaService.concluir(agendaId)
      if (data) setAgenda(prev => prev.map(a => a.id === agendaId ? toCamel(data) : a))
    }
    if (veiculoId) {
      setVeiculos(prev => prev.map(v => v.id === veiculoId ? { ...v, status: 'Entregue', dataEntrega: HOJE } : v))
    }
    if (entregaId) {
      setEntregas(prev => prev.map(e => e.id === entregaId ? { ...e, status: 'Entregue' } : e))
    }
  }, [conclusao, HOJE])

  const proximosCompromissos = useMemo(() =>
    agenda
      .filter(a => a.entregadorId === user.id && a.status === 'pendente')
      .sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')))
      .slice(0, 4),
  [agenda, user, HOJE])

  return (
    <div className="relative space-y-6 tab-enter">
      {loading && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/60 dark:bg-black/40 backdrop-blur-sm rounded-xl">
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-byd-500" />
            <p className="text-xs">Atualizando</p>
          </div>
        </div>
      )}

    <div className="space-y-6 tab-enter">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Olá, {user.nome.split(" ")[0]} </h2>
          <p className="text-sm text-slate-500 mt-1">Aqui está o resumo das suas entregas e compromissos.</p>
        </div>
      </div>

      {}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard icon={Truck} label="Entregas hoje" value={stats.myHoje} hint="Total programado" color="blue" onClick={() => onNavigate('entregas-agenda')} />
        <KpiCard icon={CheckCircle2} label="Concluídas" value={stats.concluidasHoje} hint="Histórico geral" color="green" onClick={() => onNavigate('entregues')} />
        <KpiCard icon={Calendar} label="Agenda de hoje" value={stats.agendadosHoje} hint="Compromissos pendentes" color="amber" onClick={() => onNavigate('entregas-agenda')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {}
        <div className="card overflow-hidden lg:col-span-2">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-slate-800">Entregas pendentes de hoje</h3>
              <p className="text-xs text-slate-500 mt-0.5">Toque em "Entregar" para abrir o checklist de conclusão</p>
            </div>
            <button onClick={() => onNavigate('entregas-agenda')} className="text-xs text-byd-500 font-medium hover:underline flex items-center gap-1">
              Ver agenda <ArrowRight size={12} />
            </button>
          </div>
          {stats.listaPendentes.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <CheckCircle2 size={32} className="mx-auto text-emerald-500 mb-2" />
              <p className="text-sm font-medium text-slate-700">Tudo em dia!</p>
              <p className="text-xs text-slate-500 mt-1">Nenhuma entrega pendente para hoje.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.listaPendentes.map(item => (
                <EntregaRow
                  key={item.key}
                  item={item}
                  veiculo={veiculos.find(v => v.id === item.veiculoId)}
                  cliente={clientes.find(c => c.id === item.clienteId)}
                  onMark={abrirConclusao}
                />
              ))}
            </div>
          )}
        </div>

        {}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-semibold text-slate-800">Próximos compromissos</h3>
            <button onClick={() => onNavigate('entregas-agenda')} className="text-xs text-byd-500 font-medium hover:underline">
              Ver agenda
            </button>
          </div>
          {proximosCompromissos.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <Calendar size={28} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm text-slate-500">Sem compromissos pendentes</p>
              <button onClick={() => onNavigate('entregas-agenda')} className="mt-3 btn-secondary text-xs">
                <Plus size={14} /> Adicionar
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {proximosCompromissos.map(c => (
                <div key={c.id} className="px-5 py-3 hover:bg-slate-50 transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800 truncate">{c.nome}</p>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                        <Clock size={11} />
                        {new Date(c.data + 'T00:00:00').toLocaleDateString('pt-BR')} {c.hora && ` ${c.hora}`}
                      </p>
                      {c.local && (
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                          <MapPin size={11} /> {c.local}
                        </p>
                      )}
                    </div>
                    {c.data === HOJE && (
                      <span className="badge bg-amber-100 text-amber-700 border border-amber-200 flex-shrink-0 text-[10px]">hoje</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button onClick={() => onNavigate('entregas-agenda')} className="card p-4 hover:shadow-md transition-shadow text-left flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-violet-50 flex items-center justify-center">
            <Truck size={20} className="text-violet-600" />
          </div>
          <div>
            <p className="font-medium text-slate-800">Entregas & Agenda</p>
            <p className="text-xs text-slate-500">Prontos e compromissos</p>
          </div>
        </button>
        <button onClick={() => onNavigate('clientes')} className="card p-4 hover:shadow-md transition-shadow text-left flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center">
            <Users size={20} className="text-emerald-600" />
          </div>
          <div>
            <p className="font-medium text-slate-800">Clientes</p>
            <p className="text-xs text-slate-500">Consultar contatos</p>
          </div>
        </button>
      </div>

      <ConclusaoEntregaModal
        open={!!conclusao}
        onClose={() => setConclusao(null)}
        entrega={conclusao?.entrega}
        veiculo={conclusao?.veiculo}
        cliente={conclusao?.cliente}
        userId={user.id}
        onConcluido={onEntregaConcluida}
      />
    </div>
    </div>
  )
}
