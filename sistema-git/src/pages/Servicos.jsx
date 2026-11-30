import { lazy, Suspense, useRef } from 'react'
import TaskTiming from '../components/TaskTiming'
import { completeAllServices, taskTiming } from '../utils/serviceTiming'
import { listEstimates } from '../services/operationalTracking'
import { isAdminUser, isSupervisorUser } from '../utils/roles'
import { supabase } from '../lib/supabase'
import { useDeferredValue } from 'react'
import KanbanBoard from '../components/KanbanBoard'
import { SERVICE_COLUMNS, serviceStage } from '../utils/kanban'
import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, Search, Sparkles, Save, Droplets, Film, SprayCan, ShieldCheck, Check, Clock, RefreshCw } from 'lucide-react'
import * as servicosService from '../services/servicos'
import * as veiculosService from '../services/veiculos'
import { useToast } from '../context/ToastContext'
import { formatError } from '../services/_base'

const OperationalPanel = lazy(() => import('../components/OperationalPanel'))

const ETAPAS = [
  { key: 'lavagem',    label: 'Lavagem',        icon: Droplets,    color: 'sky' },
  { key: 'pelicula',   label: "Película",       icon: Film,        color: 'violet' },
  { key: 'polimento',  label: 'Polimento',      icon: SprayCan,    color: 'amber' },
  { key: 'vitrificacao', label: "Vitrificação", icon: ShieldCheck, color: 'emerald' },
]

const PACOTES = [
  { key: 'pacote_prata',    label: "Pacote Prata" },
  { key: 'pacote_ouro',     label: "Pacote Ouro" },
  { key: 'pacote_diamante', label: "Pacote Diamante" },
]

const STATUS = {
  pendente: { label: 'Pendente', color: "semantic-status status-warning", icon: Clock },
  em_andamento: { label: "Em andamento", color: "semantic-status status-warning", icon: RefreshCw },
  concluido: { label: "Concluído", color: "semantic-status status-success", icon: Check },
}

function etapaDefault() {
  const o = {}
  for (const e of ETAPAS) o[e.key] = { status: 'pendente', obs: '' }
  return o
}

function pacoteDefault() {
  const o = {}
  for (const p of PACOTES) o[p.key] = { ativo: false, status: 'pendente' }
  return o
}

function normServico(s) {
  if (!s) return null
  const etapas = { ...etapaDefault(), ...(s.etapas || {}) }
  const pacotes = { ...pacoteDefault(), ...(s.pacotes || {}) }
  return {
    id: s.id,
    veiculoId: s.veiculoId ?? s.veiculo_id,
    etapas,
    pacotes,
    updatedAt: s.updatedAt ?? s.updated_at,
    veiculo: s.veiculo ?? null,
  }
}

export default function Servicos({ somenteLeitura = false, user } = {}) {
  const toast = useToast()
  const [veiculos, setVeiculos] = useState([])
  const [servicos, setServicos] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [filtroStatus, setFiltroStatus] = useState('all')
  const [veiculoSelecionado, setVeiculoSelecionado] = useState(null)
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const savingLock = useRef(false)
  const versionRef = useRef(null)
  const [trackingView, setTrackingView] = useState(null)
  const [estimates, setEstimates] = useState({})
  const [now, setNow] = useState(Date.now())
  const canManage = isAdminUser(user) || isSupervisorUser(user)
  const reloadEstimates = useCallback(async () => {
    const {data,error}=await listEstimates()
    if(error) { toast.error(formatError(error, 'Falha ao carregar estimativas.')); return }
    setEstimates(Object.fromEntries((data||[]).map(r=>[r.task_key,r.estimated_minutes])))
  },[toast])
  useEffect(()=>{ void reloadEstimates(); const timer=setInterval(()=>{if(!document.hidden)setNow(Date.now())},30000); return ()=>clearInterval(timer) },[reloadEstimates])


  const carregar = useCallback(async () => {
    setLoading(true)
    const [vR, sR] = await Promise.all([
      veiculosService.listar({ pageSize: 500, resumo: true }),
      servicosService.listar({ pageSize: 500, resumo: true }),
    ])
    if (vR.error) toast.error(formatError(vR.error, "Falha ao carregar veículos."))
    else setVeiculos(vR.data || [])
    if (sR.error) toast.error(formatError(sR.error, "Falha ao carregar serviços."))
    else setServicos((sR.data || []).map(normServico))
    setLoading(false)
  }, [toast])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    if (!supabase) return
    const channel = supabase.channel('tracked-services')
      .on('postgres_changes', {event:'*',schema:'public',table:'servicos'}, event => {
        if(event.eventType==='DELETE') {setServicos(prev=>prev.filter(s=>s.id!==event.old?.id)); return}
        if(!event.new?.id)return
        const next=normServico(event.new)
        setServicos(prev=>{
          if(prev.find(s=>s.id===next.id)?.updatedAt===next.updatedAt)return prev
          return [next,...prev.filter(s=>s.id!==next.id)]
        })
      }).subscribe()
    return ()=>{void supabase.removeChannel(channel)}
  },[])

  const statusPorVeiculo = useMemo(() => {
    const map = new Map()
    for (const s of servicos) {
      if (!s.veiculoId) continue
      const etapaConcluida = ETAPAS.every(e => s.etapas?.[e.key]?.status === 'concluido')
      const pacoteAtivo = Object.values(s.pacotes || {}).some(p => p.ativo)
      const algumAndamento = ETAPAS.some(e => s.etapas?.[e.key]?.status === 'em_andamento')
        || Object.values(s.pacotes || {}).some(p => p.ativo && p.status !== 'concluido')
      map.set(s.veiculoId, {
        servico: s,
        stage: serviceStage(s, ETAPAS.map(e => e.key)),
        etapaConcluida,
        pacoteAtivo,
        algumAndamento,
      })
    }
    return map
  }, [servicos])

  const veiculosFiltrados = useMemo(() => {
    const term = deferredSearch.toLowerCase().trim()
    return veiculos
      .filter(v => !term || [v.modelo, v.placa, v.chassi, v.cliente?.nome].some(x => x?.toLowerCase().includes(term)))
      .filter(v => {
        if (filtroStatus === 'all') return true
        const info = statusPorVeiculo.get(v.id)
        return (info?.stage || 'pendente') === filtroStatus
      })
  }, [veiculos, deferredSearch, filtroStatus, statusPorVeiculo])

  const getServiceStage = useCallback(v => statusPorVeiculo.get(v.id)?.stage || 'pendente', [statusPorVeiculo])

  const abrir = useCallback((v) => {
    setVeiculoSelecionado(v)
    const existente = statusPorVeiculo.get(v.id)?.servico
    versionRef.current = existente?.updatedAt || null
    const etapas = { ...etapaDefault(), ...(existente?.etapas || {}) }
    const pacotes = { ...pacoteDefault(), ...(existente?.pacotes || {}) }
    setDraft({ etapas, pacotes })
  }, [statusPorVeiculo])

  const fechar = useCallback(() => {
    setVeiculoSelecionado(null)
    setDraft(null)
  }, [])

  const salvar = useCallback(async (value = draft, keepOpen = false) => {
    if (!veiculoSelecionado || !value || somenteLeitura || savingLock.current) return
    savingLock.current=true; setSaving(true)
    try {
      const payload={...value,status:serviceStage(value,ETAPAS.map(e=>e.key))}
      const {data,error}=await servicosService.upsertPorVeiculo(veiculoSelecionado.id,payload,{expectedUpdatedAt:versionRef.current})
      if(error) throw error
      const norm=normServico(data)
      if(!norm) throw new Error('O banco não retornou o serviço salvo.')
      versionRef.current = norm.updatedAt
      setServicos(prev=>[norm,...prev.filter(item=>item.id!==norm.id)])
      const joined=data.veiculo || {}
      setVeiculos(prev=>prev.map(v=>v.id===veiculoSelecionado.id?{...v,...joined}:v))
      setDraft({etapas:norm.etapas,pacotes:norm.pacotes})
      setNow(Date.now())
      if(!keepOpen) fechar()
      toast.success('Serviço salvo com horário e responsável registrados.')
    } catch(error) { toast.error(formatError(error,'Falha ao salvar serviços.')) }
    finally { savingLock.current=false; setSaving(false) }
  },[veiculoSelecionado,draft,somenteLeitura,toast,fechar])

  const setEtapa = (key, patch) => {
    if(savingLock.current)return
    const next={...draft,etapas:{...draft.etapas,[key]:{...draft.etapas[key],...patch}}}
    void salvar(next,true)
  }
  const setPacote = (key, patch) => {
    if(savingLock.current)return
    const pacotes={...draft.pacotes}
    if(patch.ativo===true) for(const k of Object.keys(pacotes))pacotes[k]={...pacotes[k],ativo:k===key}
    else pacotes[key]={...pacotes[key],...patch}
    void salvar({...draft,pacotes},true)
  }
  const concluirTodos = () => {
    if(savingLock.current)return
    if(window.confirm('Concluir todas as etapas e o pacote ativo deste veículo? Etapas sem início registrado ficarão sem medição de execução.'))void salvar(completeAllServices(draft))
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando serviços</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Serviços</h2>
        <div className="flex flex-wrap gap-2 mt-3">
          <button className="btn-secondary" onClick={carregar}>Atualizar quadro</button>
          {canManage && <>
            <button className="btn-secondary" onClick={()=>setTrackingView({mode:'estimates'})}>Configurar estimativas</button>
            <button className="btn-secondary" onClick={()=>setTrackingView({mode:'history'})}>Histórico operacional</button>
          </>}
        </div>
        <p className="text-sm text-slate-500 mt-1">
          Acompanhe as etapas de lavagem, película, polimento e vitrificação, e ative os pacotes contratados.
        </p>
      </div>

      <div className="card p-3 sm:p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex-1">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por modelo, placa, chassi ou cliente..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
        <div className="flex items-center gap-2">
          <select value={filtroStatus} onChange={e => setFiltroStatus(e.target.value)} className="input text-sm py-2">
            <option value="all">Todos</option>
            <option value="pendente">Pendente</option>
            <option value="em_andamento">Em andamento</option>
            <option value="concluido">Concluído</option>
          </select>
        </div>
      </div>

      {veiculosFiltrados.length === 0 ? (
        <div className="card p-12 text-center">
          <Sparkles size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-lg font-medium text-slate-700">Nenhum veículo encontrado</p>
          <p className="text-sm text-slate-500 mt-1">Cadastre veículos para gerenciar seus serviços.</p>
        </div>
      ) : (
        <KanbanBoard label="Serviços por etapa" items={veiculosFiltrados} columns={SERVICE_COLUMNS} getColumn={getServiceStage} renderCard={v => {
            const info = statusPorVeiculo.get(v.id)
            const geral = info?.stage || 'pendente'
            const sInfo = STATUS[geral]
            const SIcon = sInfo.icon
            return (
              <button
                key={v.id}
                onClick={() => abrir(v)}
                className="card w-full p-4 text-left hover:shadow-md transition-shadow"
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-lg bg-byd-50 border border-byd-100 flex items-center justify-center flex-shrink-0">
                    <Sparkles size={18} className="text-byd-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-800 truncate">{v.modelo}</span>
                      <span className={`badge border text-[10px] ${sInfo.color}`}>
                        <SIcon size={11} /> {sInfo.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate">Placa {v.placa || ''}  {v.cor || ''}</p>
                    <p className="text-xs text-slate-500 truncate">{v.cliente?.nome || "Sem cliente"}</p>
                    {info && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {ETAPAS.map(e => {
                          const st = info.servico.etapas?.[e.key]?.status || 'pendente'
                          return <span key={e.key} className={`badge border text-[10px] ${st === 'concluido' ? 'semantic-status status-success' : st === 'em_andamento' ? 'semantic-status status-warning' : 'text-slate-500'}`}>
                            {st === 'concluido' && <Check size={10} />} {e.label}
                          </span>
                        })}
                      </div>
                    )}
                    <p className="text-xs text-slate-500 mt-3">{ETAPAS.filter(e => info?.servico.etapas?.[e.key]?.status === 'concluido').length}/{ETAPAS.length} etapas concluídas · Clique para {somenteLeitura ? 'consultar' : 'atualizar'}</p>
                    {info && [...Object.values(info.servico.etapas), ...Object.values(info.servico.pacotes).filter(p=>p.ativo)].some(item=>taskTiming(item,now).overdue) && <p className="badge border semantic-status status-danger mt-2">Acima da estimativa</p>}
                  </div>
                </div>
              </button>
            )
          }} />
      )}

      {veiculoSelecionado && draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 animate-fade-in" onClick={()=>{if(!savingLock.current)fechar()}}>
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-slate-200">
              <p className="font-semibold text-slate-800">{veiculoSelecionado.modelo}  {veiculoSelecionado.placa || "sem placa"}</p>
              <p className="text-xs text-slate-500">{veiculoSelecionado.cliente?.nome || "Sem cliente"}  {veiculoSelecionado.cor || ''}</p>
            </div>
            <div className="p-5 space-y-5">
              <div>
                <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><h3 className="text-sm font-semibold text-slate-700">Etapas</h3><button className="btn-ghost text-xs" onClick={()=>setTrackingView({mode:'history',vehicleId:veiculoSelecionado.id})}>Histórico do veículo</button></div>
                <p className="text-xs text-slate-500 mb-3">Cada alteração é salva imediatamente. Inicie a etapa para medir a execução; concluir sem início não cria uma duração fictícia.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ETAPAS.map(e => {
                    const Icon = e.icon
                    const cur = draft.etapas?.[e.key] || { status: 'pendente' }
                    return (
                      <div key={e.key} className="border border-slate-200 rounded-lg p-3">
                        <div className="flex items-center gap-2 mb-2">
                          <Icon size={16} className="text-slate-500" />
                          <span className="text-sm font-medium text-slate-700">{e.label}</span>
                        </div>
                        {!somenteLeitura && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {['pendente', 'em_andamento', 'concluido'].map(s => {
                              const sI = STATUS[s]
                              const SIcon = sI.icon
                              const active = cur.status === s
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  disabled={saving || cur.status===s} onClick={() => setEtapa(e.key, { status: s })}
                                  className={`px-2 py-1 rounded-md text-[11px] font-medium border inline-flex items-center gap-1 cursor-pointer ${active ? sI.color : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"}`}
                                >
                                  <SIcon size={11} /> {sI.label}
                                </button>
                              )
                            })}
                          </div>
                        )}
                        <TaskTiming task={cur} estimate={estimates[e.key]} now={now}/>
                        {somenteLeitura ? (
                          <span className={`badge border text-[10px] ${STATUS[cur.status].color}`}>{STATUS[cur.status].label}</span>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Pacotes</h3>
                <div className="space-y-2">
                  {PACOTES.map(p => {
                    const cur = draft.pacotes?.[p.key] || { ativo: false, status: 'pendente' }
                    const algumAtivo = Object.values(draft.pacotes || {}).some(x => x.ativo)
                    const disabled = !somenteLeitura && !cur.ativo && algumAtivo
                    return (
                      <div key={p.key} className={`border rounded-lg p-3 ${cur.ativo ? "border-byd-300 bg-byd-50/40" : 'border-slate-200'} ${disabled ? 'opacity-50' : ''}`}>
                        <label className={`flex items-start gap-2 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                          {!somenteLeitura && (
                            <input
                              type="checkbox"
                              checked={!!cur.ativo}
                              disabled={disabled || saving}
                              onChange={ev => setPacote(p.key, { ativo: ev.target.checked })}
                              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-byd-500 focus:ring-byd-300 disabled:cursor-not-allowed"
                            />
                          )}
                          <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span data-package={cur.ativo ? p.key : undefined} className="package-chip badge border text-sm font-medium">{p.label}</span>
                              {cur.ativo && <span className={`badge border text-[10px] ${STATUS[cur.status].color}`}>{STATUS[cur.status].label}</span>}
                            </div>
                          </div>
                        </label>
                        {cur.ativo && <TaskTiming task={cur} estimate={estimates[p.key]} now={now}/>}
                        {cur.ativo && !somenteLeitura && (
                          <div className="mt-2 ml-6 space-y-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {['pendente', 'em_andamento', 'concluido'].map(s => {
                                const sI = STATUS[s]
                                const SIcon = sI.icon
                                const active = cur.status === s
                                return (
                                  <button
                                    key={s}
                                    type="button"
                                    disabled={saving || cur.status===s} onClick={() => setPacote(p.key, { status: s })}
                                    className={`px-2 py-1 rounded-md text-[11px] font-medium border inline-flex items-center gap-1 ${active ? sI.color : "bg-white text-slate-500 border-slate-200 hover:border-slate-300"}`}
                                  >
                                    <SIcon size={11} /> {sI.label}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 p-5 border-t border-slate-200">
              <button onClick={fechar} disabled={saving} className="btn-secondary">Fechar</button>
              {!somenteLeitura && <button className="btn-secondary semantic-status status-success" disabled={saving} onClick={concluirTodos}><Check size={14}/> Concluir todos os serviços</button>}
              {!somenteLeitura && (
                <button onClick={()=>salvar()} disabled={saving} className="btn-primary">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Salvar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {trackingView && <Suspense fallback={<p role="status">Carregando acompanhamento…</p>}><OperationalPanel {...trackingView} onClose={()=>setTrackingView(null)} onChange={reloadEstimates}/></Suspense>}
    </div>
  )
}
