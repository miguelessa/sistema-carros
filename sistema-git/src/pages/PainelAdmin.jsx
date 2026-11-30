import { memo, useState, useEffect, useCallback, useMemo } from 'react'
import { ShieldCheck, Users as UsersIcon, ScrollText, Loader2, BarChart3, RefreshCw, Power, PowerOff, KeyRound } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { useSistema } from '../context/SistemaContext'
import { formatDateTime } from '../components/ui'
import AdminPermissoes from './AdminPermissoes'
import DataGovernance from '../components/DataGovernance'
import * as adminService from '../services/admin'


export default function PainelAdmin({ user }) {
  const toast = useToast()
  const { logs } = useSistema()

  const [perfis, setPerfis] = useState([])
  const [loadingPerfis, setLoadingPerfis] = useState(true)
  const [tab, setTab] = useState('usuarios')                                      
  const [stats, setStats] = useState(null)

  const carregarPerfis = useCallback(async () => {
    setLoadingPerfis(true)
    const { data, error } = await adminService.listarPerfis()
    if (error) {
      toast.error("Falha ao carregar perfis.")
      console.error("[admin] perfis:", error)
    } else {
      setPerfis(data || [])
    }
    setLoadingPerfis(false)
  }, [toast])

  const carregarStats = useCallback(async () => {
    const { data, error } = await adminService.estatisticas()
    if (!error && data) setStats(data)
  }, [])

  useEffect(() => {
    carregarPerfis()
    carregarStats()
  }, [carregarPerfis, carregarStats])

  const toggleAtivo = useCallback(async (p) => {
    const { error } = await adminService.atualizarPerfil(p.id, { ativo: !p.ativo })
    if (error) {
      toast.error("Falha ao atualizar perfil.")
      return
    }
    setPerfis(prev => prev.map(x => x.id === p.id ? { ...x, ativo: !x.ativo } : x))
    toast.success(p.ativo ? "Perfil desativado." : "Perfil ativado.")
  }, [toast])

  const tabs = useMemo(() => [
    { id: 'usuarios', label: "Usuários", icon: UsersIcon },
    { id: 'permissoes', label: "Permissões", icon: KeyRound },
    { id: 'logs', label: 'Logs', icon: ScrollText },
    { id: 'relatorios', label: "Relatórios", icon: BarChart3 },
    { id: 'seguranca', label: 'Dados e segurança', icon: ShieldCheck },
  ], [])

  return (
    <div className="space-y-5 tab-enter">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <ShieldCheck size={22} className="text-byd-500" />
          Painel Admin
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Gestão de perfis, logs e relatórios. Sem acesso a agendas e clientes.
        </p>
      </div>

      {tab === 'seguranca' && <DataGovernance />}
      <div className="flex bg-slate-100 rounded-lg p-1 overflow-x-auto">
        {tabs.map(t => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                tab === t.id ? "bg-white text-slate-800 shadow-sm" : 'text-slate-500'
              }`}
            >
              <Icon size={14} /> {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'usuarios' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-800">Perfis ativos</h3>
            <button onClick={carregarPerfis} className="btn-secondary text-xs"><RefreshCw size={14} /> Atualizar</button>
          </div>
          {loadingPerfis ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className="table-header">Nome</th>
                      <th className="table-header">E-mail</th>
                      <th className="table-header">Perfil</th>
                      <th className="table-header">Ativo</th>
                      <th className="table-header text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {perfis.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="table-cell font-medium text-slate-800">{p.nome || ''}</td>
                        <td className="table-cell text-slate-600">{p.email}</td>
                        <td className="table-cell"><span className="badge bg-slate-100 text-slate-700">{p.perfil}</span></td>
                        <td className="table-cell">
                          {p.ativo
                            ? <span className="badge bg-emerald-100 text-emerald-700 border border-emerald-200">ativo</span>
                            : <span className="badge bg-slate-200 text-slate-600 border border-slate-300">inativo</span>}
                        </td>
                        <td className="table-cell text-right">
                          <button onClick={() => toggleAtivo(p)} className="btn-secondary text-xs">
                            {p.ativo ? <><PowerOff size={14} /> Desativar</> : <><Power size={14} /> Ativar</>}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {perfis.length === 0 && (
                      <tr><td colSpan={5} className="text-center py-8 text-slate-400">Nenhum perfil encontrado.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'permissoes' && (
        <AdminPermissoes />
      )}

      {tab === 'logs' && (
        <section className="space-y-3">
          <h3 className="font-semibold text-slate-800">Logs recentes</h3>
          {logs.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-500">Nenhum log registrado.</div>
          ) : (
            <div className="card divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {logs.slice(0, 100).map(l => (
                <div key={l.id} className="p-3 text-xs flex items-start gap-3">
                  <span className="text-slate-400 whitespace-nowrap">{formatDateTime(l.timestamp)}</span>
                  <span className="badge bg-slate-100 text-slate-700">{l.acao}</span>
                  <span className="text-slate-700 flex-1">{l.detalhes}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'relatorios' && (
        <section className="space-y-3">
          <h3 className="font-semibold text-slate-800">Relatórios resumidos</h3>
          {!stats ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <RelatorioCard label="Clientes" value={stats.clientes} />
              <RelatorioCard label="Veículos" value={stats.veiculos} />
              <RelatorioCard label="Entregas" value={stats.entregas} />
              <RelatorioCard label="Concluídas" value={stats.entregasConcluidas} />
            </div>
          )}
        </section>
      )}
    </div>
  )
}

const RelatorioCard = memo(function RelatorioCard({ label, value }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-slate-500 uppercase tracking-wider">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-800">{value ?? ''}</p>
    </div>
  )
})
