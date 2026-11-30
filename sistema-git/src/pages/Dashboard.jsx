import { memo, useMemo, useEffect, useState, useCallback } from 'react'
import { Car, Truck, Users, TrendingUp, Package, Clock, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { DonutChart, LineChart, BarChart } from '../components/Charts'
import * as veiculosService from '../services/veiculos'
import * as clientesService from '../services/clientes'
import * as entregasService from '../services/entregas'
import { useToast } from '../context/ToastContext'
import { toCamel } from '../services/_base'

const STATUS_COLORS = {
  'Entregue': '#526777',
  "Em serviço": '#8495a3',
  'Pronto': '#a6afb7',
  'Atrasado': '#5f6268',
}

const KpiCard = memo(function KpiCard({ icon: Icon, label, value, hint, color = 'byd', trend }) {
  const colorMap = {
    byd: "bg-byd-50 text-byd-600",
    green: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    violet: "bg-violet-50 text-violet-600",
  }
  return (
    <div className="card p-5 hover:shadow-md transition-shadow duration-200">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
          <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-800">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${colorMap[color]}`}>
          <Icon size={22} />
        </div>
      </div>
      {trend !== undefined && (
        <div className="mt-3 flex items-center gap-1 text-xs">
          <TrendingUp size={14} className={trend >= 0 ? 'text-emerald-500' : 'text-red-500'} />
          <span className={trend >= 0 ? 'text-emerald-600' : 'text-red-600'}>
            {trend > 0 ? '+' : ''}{trend}% este mês
          </span>
        </div>
      )}
    </div>
  )
})

const Movimentacoes = memo(function Movimentacoes({ veiculos, clientes, entregas }) {
  const items = useMemo(() =>
    [...entregas].sort((a, b) => (b.saida || '').localeCompare(a.saida || '')).slice(0, 5),
  [entregas])
  return (
    <div className="divide-y divide-slate-100">
      {items.map((e) => {
        const veiculo = veiculos.find(v => v.id === e.veiculoId)
        const cliente = clientes.find(c => c.id === e.clienteId)
        const cor =
          e.status === 'Entregue' ? "bg-emerald-100 text-emerald-700 border-emerald-200" :
          e.status === "Em rota" ? "bg-blue-100 text-blue-700 border-blue-200" :
          e.status === 'Atrasado' ? "bg-red-100 text-red-700 border-red-200" :
          e.status === 'Pendente' ? "bg-orange-100 text-orange-700 border-orange-200" :
          "bg-amber-100 text-amber-700 border-amber-200"
        return (
          <div key={e.id} className="px-5 py-3 hover:bg-slate-50 transition-colors flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
              <Car size={16} className="text-slate-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-800 truncate">
                {veiculo?.modelo || "Veículo"} <span className="text-slate-400"></span> {cliente?.nome?.split(" ")[0] || 'Cliente'}
              </p>
              <p className="text-xs text-slate-500 truncate">{e.destino}</p>
            </div>
            <span className={`badge border ${cor}`}>{e.status}</span>
          </div>
        )
      })}
    </div>
  )
})

export default function Dashboard() {
  const toast = useToast()
  const [veiculos, setVeiculos] = useState([])
  const [clientes, setClientes] = useState([])
  const [entregas, setEntregas] = useState([])
  const [loading, setLoading] = useState(true)

  const carregar = useCallback(async () => {
    setLoading(true)
    const [vRes, cRes, eRes] = await Promise.all([
      veiculosService.listar({ pageSize: 500 }),
      clientesService.listar({ pageSize: 500 }),
      entregasService.listar({ pageSize: 500 }),
    ])
    if (vRes.error) {
      toast.error("Falha ao carregar dashboard.")
      console.error("[dashboard] veiculos:", vRes.error)
    } else {
      setVeiculos((vRes.data || []).map(toCamel))
    }
    if (cRes.error) console.error("[dashboard] clientes:", cRes.error)
    else setClientes((cRes.data || []).map(r => ({ ...r, cpf: r.cpfCnpj || r.cpf })))
    if (eRes.error) console.error("[dashboard] entregas:", eRes.error)
    else setEntregas((eRes.data || []).map(toCamel))
    setLoading(false)
  }, [toast])

  useEffect(() => {
    carregar()
  }, [carregar])

  const stats = useMemo(() => {
    const totalVeiculos = veiculos.length
    const totalClientes = clientes.length
    const entregasAndamento = entregas.filter(e => ["Em rota", "Em preparação", 'Pendente'].includes(e.status)).length
    const entregasConcluidas = entregas.filter(e => e.status === 'Entregue').length
    const entregasAtrasadas = entregas.filter(e => e.status === 'Atrasado').length
    const taxaEntrega = totalVeiculos > 0 ? Math.round((entregasConcluidas / totalVeiculos) * 100) : 0

    const statusData = veiculos.reduce((acc, v) => {
      acc[v.status] = (acc[v.status] || 0) + 1
      return acc
    }, {})
    const statusChart = Object.entries(statusData).map(([name, value]) => ({
      name, value, color: STATUS_COLORS[name] || '#94a3b8'
    }))

    const modelosCount = veiculos.reduce((acc, v) => {
      const m = v.modelo.replace("BYD ", '')
      acc[m] = (acc[m] || 0) + 1
      return acc
    }, {})
    const modelosChart = Object.entries(modelosCount)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)

    return {
      totalVeiculos, totalClientes, entregasAndamento, entregasConcluidas,
      entregasAtrasadas, taxaEntrega, statusChart, modelosChart,
    }
  }, [veiculos, clientes, entregas])

  const entregasPorMes = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, i) => {
      const month = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)
      const rows = entregas.filter(e => {
        const date = new Date(e.saida || e.createdAt)
        return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth()
      })
      return { mes: month.toLocaleDateString('pt-BR', { month: 'short' }), Entregues: rows.filter(e => e.status === 'Entregue').length, Pendentes: rows.filter(e => e.status === 'Pendente').length }
    })
  }, [entregas])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando dashboard</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 tab-enter">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Visão Geral</h2>
        <p className="text-sm text-slate-500 mt-1">Acompanhe os indicadores da operação de entrega de veículos.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard icon={Car} label="Veículos" value={stats.totalVeiculos} hint="Total cadastrados" color="byd" />
        <KpiCard icon={Users} label="Clientes" value={stats.totalClientes} hint="Ativos e inativos" color="blue" />
        <KpiCard icon={Truck} label="Em Andamento" value={stats.entregasAndamento} hint="Rota ou preparação" color="amber" />
        <KpiCard icon={Package} label="Concluídas" value={stats.entregasConcluidas} hint={`Taxa: ${stats.taxaEntrega}%`} color="green" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard icon={Clock} label="Pendentes" value={entregas.filter(e => e.status === 'Pendente').length} hint="Aguardando saída" color="amber" />
        <KpiCard icon={AlertCircle} label="Atrasadas" value={stats.entregasAtrasadas} hint="Atenção necessária" color="red" />
        <KpiCard icon={CheckCircle2} label="Status do Pátio" value={`${stats.statusChart.find(s => s.name === 'Entregue')?.value || 0} entregues`} hint="última atualização: agora" color="violet" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="font-semibold text-slate-800 mb-4">Status dos Veículos no Pátio</h3>
          <DonutChart data={stats.statusChart} />
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-slate-800 mb-4">Entregas por Mês</h3>
          <LineChart
            data={entregasPorMes}
            lines={[
              { key: 'Entregues', label: 'Entregues', color: '#526777' },
              { key: 'Pendentes', label: 'Pendentes', color: '#919397' },
            ]}
          />
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold text-slate-800 mb-4">Veículos por Modelo</h3>
        <BarChart data={stats.modelosChart} color="#607888" />
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Últimas Movimentações</h3>
          <span className="text-xs text-slate-500">Atualizado agora</span>
        </div>
        <Movimentacoes veiculos={veiculos} clientes={clientes} entregas={entregas} />
      </div>
    </div>
  )
}
