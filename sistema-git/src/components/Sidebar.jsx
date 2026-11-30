import { memo } from 'react'
import { X, LayoutDashboard, Car, Users, Truck, ClipboardList, LogOut, CheckCircle2, UserCog, ShieldCheck, BellRing, ScrollText, ListChecks, Sparkles } from 'lucide-react'
import { menuPerfilKey } from '../utils/roles.js'





const MENUS = {
  admin: [
    { id: 'painel-admin', label: "Painel Admin", icon: ShieldCheck },
    { id: 'admin-usuarios', label: "Usuários", icon: UserCog },
    { id: 'notificacoes', label: "Notificações", icon: BellRing },
  ],
  supervisor: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'veiculos', label: "Veículos / Estoque", icon: Car },
    { id: 'veiculos-detalhes', label: "Visão Detalhada", icon: ListChecks },
    { id: 'servicos', label: "Serviços", icon: Sparkles },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'entregues', label: 'Entregues', icon: CheckCircle2 },
    { id: 'logs', label: "Painel de Logs", icon: ScrollText },
  ],
  operador: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'veiculos', label: "Veículos / Estoque", icon: Car },
    { id: 'veiculos-detalhes', label: "Visão Detalhada", icon: ListChecks },
    { id: 'servicos', label: "Serviços", icon: Sparkles },
    { id: 'clientes', label: 'Clientes', icon: Users },
  ],
  entregador: [
    { id: 'dashboard', label: "Início", icon: LayoutDashboard },
    { id: 'entregas-agenda', label: "Entregas & Agenda", icon: Truck },
    { id: 'entregues', label: 'Entregues', icon: CheckCircle2 },
    { id: 'clientes', label: 'Clientes', icon: Users },
  ],
}

function SidebarImpl({ user, active, onNavigate, mobileOpen, onMobileClose, onLogout, badgeSolicitacoes = 0 }) {
  const perfilKey = menuPerfilKey(user)
  const menuItems = MENUS[perfilKey] || MENUS.operador
  const visaoLabel = perfilKey === 'admin'
    ? "Visão do Admin"
    : perfilKey === 'supervisor'
      ? "Visão do Supervisor"
      : user?.perfil === 'operador'
        ? "Visão do Operador"
        : "Visão do Entregador"
  const papelLabel = perfilKey === 'admin'
    ? 'Admin'
    : perfilKey === 'supervisor'
      ? 'Supervisor'
      : (user?.perfil || 'operador')
  const initials = user ? user.nome.split(" ").slice(0, 2).map(n => n[0]).join('').toUpperCase() : ''

  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden animate-fade-in" onClick={onMobileClose} />
      )}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200
                    transform transition-transform duration-300 ease-in-out
                    dark:bg-black dark:border-neutral-800
                    ${mobileOpen ? 'translate-x-0' : "-translate-x-full lg:translate-x-0"}
                    flex flex-col`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 dark:border-neutral-800 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-byd-500 flex items-center justify-center text-white font-bold text-sm">GF</div>
            <div>
              <div className="font-semibold text-slate-800 text-sm leading-tight">Gestão de Frota</div>
              <div className="text-[11px] text-slate-500 leading-tight">
                {visaoLabel}
              </div>
            </div>
          </div>
          <button onClick={onMobileClose} className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100" aria-label="Fechar menu">
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {menuItems.map((item) => {
            const Icon = item.icon
            const isActive = active === item.id

            const badge = (item.id === 'logs' && badgeSolicitacoes > 0) ? badgeSolicitacoes : null
            return (
              <button
                key={item.id}
                onClick={() => { onNavigate(item.id); onMobileClose() }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                          transition-all duration-200 group
                          ${isActive ? "bg-byd-50 text-byd-600" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
              >
                <Icon size={20} className={`flex-shrink-0 transition-colors ${isActive ? 'text-byd-500' : "text-slate-400 group-hover:text-slate-600"}`} />
                <span className="flex-1 text-left">{item.label}</span>
                {badge && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                    {badge}
                  </span>
                )}
                {isActive && !badge && <span className="w-1.5 h-1.5 rounded-full bg-byd-500" />}
              </button>
            )
          })}
        </nav>

        {}
        <div className="p-3 border-t border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-3 px-2 py-2 mb-1">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-byd-400 to-byd-600 flex items-center justify-center text-white font-semibold text-xs flex-shrink-0">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-slate-800 truncate">{user?.nome}</div>
              <div className="text-xs text-slate-500 truncate capitalize">{papelLabel}</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
          >
            <LogOut size={16} />
            Sair
          </button>
        </div>
      </aside>
    </>
  )
}

export default memo(SidebarImpl)
