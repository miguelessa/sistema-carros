import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import BotaoHome from './components/BotaoHome'
import AtalhoRodape from './components/AtalhoRodape'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import { SistemaProvider, useSistema } from './context/SistemaContext'
import { ToastProvider } from './context/ToastContext.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { isAdminUser, isSupervisorUser } from './utils/roles.js'
import { Loader2 } from 'lucide-react'

const Login = lazy(() => import('./pages/Login'))

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Veiculos = lazy(() => import('./pages/Veiculos'))
const VeiculosDetalhes = lazy(() => import('./pages/VeiculosDetalhes'))
const Clientes = lazy(() => import('./pages/Clientes'))
const PainelLogs = lazy(() => import('./pages/PainelLogs'))
const Servicos = lazy(() => import('./pages/Servicos'))
const AdminUsuarios = lazy(() => import('./pages/AdminUsuarios'))
const PainelAdmin = lazy(() => import('./pages/PainelAdmin'))
const Notificacoes = lazy(() => import('./pages/Notificacoes'))

const EntregadorDashboard = lazy(() => import('./pages/EntregadorDashboard'))
const EntregasAgenda = lazy(() => import('./pages/EntregasAgenda'))
const Entregues = lazy(() => import('./pages/Entregues'))
const EntregaDetalhes = lazy(() => import('./pages/EntregaDetalhes'))

function PageFallback() {
  return (
    <div className="flex items-center justify-center py-24">
      <div className="flex flex-col items-center gap-3 text-slate-400">
        <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
        <p className="text-sm">Carregando</p>
      </div>
    </div>
  )
}

function BootGate() {
  const { loading, user, profile, signOut, syncProfile } = useAuth()
  const [syncing, setSyncing] = useState(false)
  const [syncTried, setSyncTried] = useState(false)

  useEffect(() => {
    if (loading || !user || profile || syncTried) return
    let cancelled = false
    ;(async () => {
      setSyncing(true)
      try {
        if (typeof syncProfile === 'function') await syncProfile()
      } finally {
        if (!cancelled) {
          setSyncing(false)
          setSyncTried(true)
        }
      }
    })()
    return () => { cancelled = true }
  }, [loading, user, profile, syncTried, syncProfile])

  if (loading || (user && !profile && (syncing || !syncTried))) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <PageFallback />
      </div>
    )
  }

  if (!user || !profile || profile.ativo !== true) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Login />
      </Suspense>
    )
  }

  return (
    <SistemaProvider currentUser={user}>
      <AppShell user={user} profile={profile} onLogout={signOut} />
    </SistemaProvider>
  )
}

function AppShell({ user, profile, onLogout }) {
  const { solicitacoes } = useSistema()


  const appUser = useMemo(() => ({
    id: user.id,
    email: user.email,
    nome: profile.nome || user.email,
    perfil: profile.perfil,
    nivel: profile.nivel || 'operador',
    telefone: profile.telefone,
    permissoes: profile.permissoes || [],
    ativo: profile.ativo,
  }), [user.id, user.email, profile.nome, profile.perfil, profile.nivel, profile.telefone, profile.permissoes, profile.ativo])

  const isAdmin = useMemo(() => isAdminUser(appUser), [appUser])

  const initialActive = useMemo(() => {
    const admin = isAdminUser({
      email: user.email,
      perfil: profile.perfil,
      nivel: profile.nivel,
      ativo: profile.ativo,
    })
    const fallback = admin ? 'painel-admin' : 'dashboard'
    if (typeof window === 'undefined') return fallback
    try {
      const stored = window.localStorage.getItem(`byd:active:${user.id}`)
      return stored || fallback
    } catch {
      return fallback
    }
  }, [user.id, user.email, profile.perfil, profile.nivel])

  const [active, setActive] = useState(initialActive)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [detalheId, setDetalheId] = useState(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(`byd:active:${user.id}`, active)
    } catch {
      
    }
  }, [active, user.id])

  const solicitacoesPendentes = useMemo(
    () => solicitacoes.filter(s => s.status === 'pendente').length,
    [solicitacoes]
  )

  const handleHome = useCallback(
    () => setActive(isAdmin ? 'painel-admin' : 'dashboard'),
    [isAdmin],
  )

  const renderPage = useMemo(() => () => {
    if (active === 'entrega-detalhes') {

      return (
        <EntregaDetalhes
          entregaId={detalheId}
          onBack={() => { setDetalheId(null); setActive('entregues') }}
        />
      )
    }
    if (isSupervisorUser(appUser)) {
      switch (active) {
        case 'dashboard':
          return <Dashboard />
        case 'veiculos':
          return <Veiculos user={appUser} />
        case 'veiculos-detalhes':
          return <VeiculosDetalhes user={appUser} />
        case 'servicos':
          return <Servicos user={appUser} />
        case 'clientes':
          return <Clientes user={appUser} />
        case 'entregues':
          return <Entregues user={appUser} onVerDetalhes={(id) => { setDetalheId(id); setActive('entrega-detalhes') }} />
        case 'logs':
          return <PainelLogs readOnly />
        case 'notificacoes':
          return <Notificacoes user={appUser} />
        default:
          return <Dashboard />
      }
    }
    if (appUser.perfil === 'operador') {
      switch (active) {
        case 'admin-usuarios':

          if (!isAdmin) return <Dashboard />
          return <AdminUsuarios />
        case 'painel-admin':
          if (!isAdmin) return <Dashboard />
          return <PainelAdmin user={appUser} onNavigate={setActive} />
        case 'veiculos':
          return <Veiculos user={appUser} />
        case 'veiculos-detalhes':
          return <VeiculosDetalhes user={appUser} />
        case 'servicos':
          return <Servicos user={appUser} />
        case 'clientes':

          if (isAdmin) return <PainelAdmin user={appUser} onNavigate={setActive} />
          return <Clientes user={appUser} somenteLeitura />
        case 'logs':
          if (!isAdmin) return <Dashboard />
          return <PainelLogs user={appUser} />
        case 'dashboard':
          return <Dashboard />
        case 'notificacoes':
          return <Notificacoes user={appUser} />
        default:
          return isAdmin
            ? <PainelAdmin user={appUser} onNavigate={setActive} />
            : <Dashboard />
      }
    }

    switch (active) {
      case 'dashboard':
        return <EntregadorDashboard user={appUser} onNavigate={setActive} />
      case 'entregas-agenda':
      case 'veiculos':
        return <EntregasAgenda user={appUser} onNavigate={setActive} />
      case 'entregues':
        return <Entregues user={appUser} onVerDetalhes={(id) => { setDetalheId(id); setActive('entrega-detalhes') }} />
      case 'clientes':
        return <Clientes user={appUser} somenteLeitura />
      case 'notificacoes':
        return <Notificacoes user={appUser} />
      default:
        return <EntregadorDashboard user={appUser} onNavigate={setActive} />
    }
  }, [appUser, active, isAdmin, detalheId])

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-black">
      <Sidebar
        user={appUser}
        active={active}
        onNavigate={setActive}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        onLogout={onLogout}
        badgeSolicitacoes={solicitacoesPendentes}
      />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Header user={appUser} onMenuClick={() => setMobileOpen(true)} active={active} onNavigate={setActive} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Suspense fallback={<PageFallback />}>
            {renderPage()}
          </Suspense>
          {appUser.perfil === 'entregador' && <AtalhoRodape />}
        </main>
      </div>
      <BotaoHome onHome={handleHome} />
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BootGate />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}