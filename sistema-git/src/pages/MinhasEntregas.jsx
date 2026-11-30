import { memo, useMemo, useEffect, useState, useCallback } from 'react'
import { Truck, CheckCircle2, Car, MapPin, Calendar, BarChart3, AlertTriangle, Loader2 } from 'lucide-react'
import { DonutChart } from '../components/Charts'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import * as entregasService from '../services/entregas'
import { toCamel } from '../services/_base'



export default function MinhasEntregas({ user }) {
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [loading, setLoading] = useState(true)

  const carregar = useCallback(async () => {
    setLoading(true)
    const [vRes, cRes, eRes] = await Promise.all([
      veiculosService.listar({ pageSize: 500 }),
      clientesService.listar({ pageSize: 500 }),
      entregasService.listar({ motoristaId: user.id, pageSize: 500 }),
    ])
    if (vRes.error) console.error("[minhas] veiculos:", vRes.error)
    else setVeiculos((vRes.data || []).map(toCamel))
    if (cRes.error) console.error("[minhas] clientes:", cRes.error)
    else setClientes((cRes.data || []).map(r => ({ ...r, cpf: r.cpfCnpj || r.cpf })))
    if (eRes.error) console.error("[minhas] entregas:", eRes.error)
    else setEntregas((eRes.data || []).map(toCamel))
    setLoading(false)
  }, [user])

  useEffect(() => {
    carregar()
  }, [carregar])

  const stats = useMemo(() => {
    const minhas = entregas.filter(e =>
      (e.motoristaId != null && e.motoristaId === user.id) ||
      (e.motorista && e.motorista === user.nome)
    )
    const concluidas = minhas.filter(e => e.status === 'Entregue')
    const emAberto = minhas.filter(e => e.status !== 'Entregue' && e.status !== 'Cancelado')
    const atrasadas = minhas.filter(e => e.status === 'Atrasado')

    return {
      total: minhas.length,
      concluidas: concluidas.length,
      emAberto: emAberto.length,
      atrasadas: atrasadas.length,
      taxaConclusao: minhas.length ? Math.round((concluidas.length / minhas.length) * 100) : 0,
    }
  }, [entregas, user])

  const distribuicao = useMemo(() => {
    const cont = {}
    const minhas = entregas.filter(e =>
      (e.motoristaId != null && e.motoristaId === user.id) ||
      (e.motorista && e.motorista === user.nome)
    )
    for (const e of minhas) {
      cont[e.status] = (cont[e.status] || 0) + 1
    }
    return Object.entries(cont).map(([name, value]) => ({ name, value }))
  }, [entregas, user])

  const historico = useMemo(() => {
    return entregas
      .filter(e =>
        ((e.motoristaId != null && e.motoristaId === user.id) ||
         (e.motorista && e.motorista === user.nome)) &&
        e.status === 'Entregue'
      )
      .slice()
      .sort((a, b) => (b.saida || '').localeCompare(a.saida || ''))
      .slice(0, 8)
  }, [entregas, user])

  const KpiCard = memo(function KpiCard({ icon: Icon, label, value, hint, color }) {
    const colorMap = {
      blue: "bg-blue-50 text-blue-600",
      green: "bg-emerald-50 text-emerald-600",
      amber: "bg-amber-50 text-amber-600",
      violet: "bg-violet-50 text-violet-600",
      red: "bg-red-50 text-red-600",
    }
    return (
      <div className="card p-5">
        <div className="flex items-start justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
            <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-800">{value}</p>
            {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
          </div>
          <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${colorMap[color] || "bg-slate-50 text-slate-600"}`}>
            <Icon size={22} />
          </div>
        </div>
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
    <div className="space-y-6 tab-enter">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Minhas Entregas</h2>
        <p className="text-sm text-slate-500 mt-1">
          Visualização do seu histórico e desempenho  {user.nome.split(" ")[0]}
        </p>
      </div>

      {}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <KpiCard icon={CheckCircle2} label="Concluídas" value={stats.concluidas} hint={`${stats.taxaConclusao}% de conclusão`} color="green" />
        <KpiCard icon={Truck} label="Em aberto" value={stats.emAberto} hint="Não concluídas" color="blue" />
      </div>

      {stats.atrasadas > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-xs text-red-800">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <span>Você tem <strong>{stats.atrasadas}</strong> entrega(s) marcada(s) como <strong>Atrasada</strong> no histórico. Use o Painel de Logs (gestor) ou solicite revisão.</span>
        </div>
      )}

      {}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center gap-2 mb-3">
            <BarChart3 size={18} className="text-byd-500" />
            <h3 className="font-semibold text-slate-800">Status geral</h3>
          </div>
          <p className="text-xs text-slate-500 mb-3">Distribuição por status</p>
          <DonutChart data={distribuicao} size={180} />
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-2 mb-3">
            <Calendar size={18} className="text-byd-500" />
            <h3 className="font-semibold text-slate-800">Histórico recente</h3>
          </div>
          <p className="text-xs text-slate-500 mb-3">Suas Últimas 8 entregas concluídas</p>
          {historico.length === 0 ? (
            <div className="text-center py-8 text-sm text-slate-400">Nenhuma entrega concluída ainda.</div>
          ) : (
            <div className="divide-y divide-slate-100 -mx-2">
              {historico.map(e => {
                const v = veiculos.find(v => v.id === e.veiculoId)
                const c = clientes.find(c => c.id === e.clienteId)
                return (
                  <div key={e.id} className="flex items-center gap-3 px-2 py-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
                      <Car size={14} className="text-emerald-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {v?.modelo || "Veículo"} <span className="text-slate-400"></span> {c?.nome?.split(" ")[0] || 'Cliente'}
                      </p>
                      <p className="text-xs text-slate-500 truncate flex items-center gap-1.5">
                        <Calendar size={11} /> {formatarData(e.saida)}  {v?.placa}  {e.distancia || 0}km
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function formatarData(iso) {
  if (!iso) return ''
  const [data, hora] = iso.split(" ")
  const [y, m, d] = data.split('-')
  return `${d}/${m}/${y}${hora ? " " + hora : ''}`
}
