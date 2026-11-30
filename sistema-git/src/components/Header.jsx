import { memo } from 'react'
import { Menu, Search, Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext.jsx'
import { menuPerfilKey } from '../utils/roles.js'
import NotificacoesBell from './NotificacoesBell.jsx'

function HeaderImpl({ user, onMenuClick, active, onNavigate }) {
  const { theme, toggleTheme } = useTheme()
  const perfilKey = menuPerfilKey(user)

  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 flex-shrink-0 dark:bg-black dark:border-neutral-800">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-byd-300 dark:text-neutral-300 dark:hover:bg-neutral-900"
          aria-label="Abrir menu"
        >
          <Menu size={22} />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold text-slate-800 truncate dark:text-neutral-100">
            {activeLabel(active, perfilKey)}
          </h1>
          {user?.perfil === 'entregador' && (
            <p className="text-xs text-slate-500 truncate dark:text-neutral-400">{greeting()}, {user.nome.split(" ")[0]}!</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg w-64 dark:bg-neutral-950 dark:border-neutral-800">
          <Search size={16} className="text-slate-400" />
          <input type="text" placeholder="Buscar..." className="bg-transparent border-0 outline-none text-sm w-full text-slate-700 placeholder-slate-400 dark:text-neutral-200 dark:placeholder-neutral-500" />
        </div>
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-byd-300 dark:text-neutral-300 dark:hover:bg-neutral-900"
          aria-label={`Alternar para tema ${theme === 'dark' ? 'claro' : 'escuro'}`}
        >
          {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <NotificacoesBell user={user} onOpenPage={onNavigate} />
      </div>
    </header>
  )
}

export default memo(HeaderImpl)

const LABELS = {
  admin: {
    'painel-admin': "Painel Admin",
    'admin-usuarios': "Usuários",
    notificacoes: "Notificações",
  },
  supervisor: {
    dashboard: 'Dashboard',
    veiculos: "Veículos / Estoque",
    clientes: "Cadastro de Clientes",
    servicos: "Serviços",
    entregues: 'Entregues',
    logs: "Painel de Logs",
    notificacoes: "Notificações",
  },
  operador: {
    dashboard: 'Dashboard',
    veiculos: "Veículos / Estoque",
    servicos: "Serviços",
    clientes: 'Clientes',
  },
  entregador: {
    dashboard: "Início",
    'entregas-agenda': "Entregas & Agenda",
    entregues: 'Entregues',
    clientes: 'Clientes',
  },
}

function activeLabel(active, perfilKey) {
  return (LABELS[perfilKey] || LABELS.operador)[active] || "Gestão de Frota"
}

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return "Bom dia"
  if (h < 18) return "Boa tarde"
  return "Boa noite"
}
