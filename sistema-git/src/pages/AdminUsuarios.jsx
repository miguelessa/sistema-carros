import { useState, useMemo, useCallback, useEffect } from 'react'
import { Search, UserCog, Shield, ShieldOff, Loader2, UserCheck, Key, Truck, ClipboardCheck } from 'lucide-react'
import Modal from '../components/Modal'
import { useToast } from '../context/ToastContext'
import { requireSupabase } from '../lib/supabase'
import * as adminService from '../services/admin'

const PERFIL_LABELS = {
  operador: 'Operador',
  entregador: 'Entregador',
  supervisor: 'Supervisor',
}

function badgePerfilClass(perfil) {
  if (perfil === 'operador') return "bg-byd-50 text-byd-700 border-byd-200"
  if (perfil === 'supervisor') return "bg-amber-50 text-amber-700 border-amber-200"
  return "bg-violet-50 text-violet-700 border-violet-200"
}

function maskEmail(v) {
  return String(v || '').trim().toLowerCase()
}

function isValidEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim())
}

export default function AdminUsuarios() {
  const toast = useToast()
  const [usuarios, setUsuarios] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [novoUsuarioEmail, setNovoUsuarioEmail] = useState('')
  const [novoUsuarioSenha, setNovoUsuarioSenha] = useState('')
  const [novoUsuarioPerfil, setNovoUsuarioPerfil] = useState('entregador')
  const [creatingUser, setCreatingUser] = useState(false)
  const [modalPasswordUser, setModalPasswordUser] = useState(null)
  const [modalPasswordValue, setModalPasswordValue] = useState('')
  const [settingPassword, setSettingPassword] = useState(false)
  const [confirmPromover, setConfirmPromover] = useState(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await requireSupabase()
        .from('usuarios')
        .select("id, email, nome, perfil, ativo")
        .order('nome', { ascending: true })
      if (error) {
        console.error("[admin] usuarios:", error)
        setUsuarios([])
      } else {
        setUsuarios(data || [])
      }
    } catch (e) {
      console.error("[admin] usuarios (offline):", e)
      setUsuarios([])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const criarUsuario = useCallback(async (e) => {
    e?.preventDefault?.()
    const email = maskEmail(novoUsuarioEmail)
    if (!isValidEmail(email)) {
      toast.error("Informe um e-mail válido para o novo usuário.")
      return
    }

    setCreatingUser(true)
    const { data, error } = await adminService.criarUsuario(
      email,
      novoUsuarioSenha || undefined,
      novoUsuarioPerfil,
    )
    setCreatingUser(false)

    if (error) {
      toast.error(error.message || "Falha ao criar o usuário.")
      return
    }

    setNovoUsuarioEmail('')
    setNovoUsuarioSenha('')
    setNovoUsuarioPerfil('entregador')
    toast.success(`Usuário ${PERFIL_LABELS[novoUsuarioPerfil] || novoUsuarioPerfil} criado.`)
    await carregar()
  }, [novoUsuarioEmail, novoUsuarioSenha, novoUsuarioPerfil, toast, carregar])

  const promover = useCallback(async (email) => {
    setConfirmPromover(null)
    const { data, error } = await adminService.promoverExistente(email)
    if (error) {
      toast.error("Falha ao promover usuário.")
      return
    }
    if (data) {
      setUsuarios(prev => prev.map(u => u.email === email ? { ...u, perfil: 'operador' } : u))
    }
    toast.success("Usuário promovido a operador.")
  }, [toast])

  const tornarSupervisor = useCallback(async (u) => {
    const { data, error } = await adminService.definirPerfil(u.id, 'supervisor')
    if (error) {
      toast.error("Falha ao definir perfil de supervisor.")
      return
    }
    setUsuarios(prev => prev.map(x => x.id === u.id ? { ...x, perfil: 'supervisor' } : x))
    toast.success(`${u.nome || u.email} agora é supervisor.`)
    return data
  }, [toast])

  const tornarEntregador = useCallback(async (u) => {
    const { data, error } = await adminService.definirPerfil(u.id, 'entregador')
    if (error) {
      toast.error("Falha ao definir perfil de entregador.")
      return
    }
    setUsuarios(prev => prev.map(x => x.id === u.id ? { ...x, perfil: 'entregador' } : x))
    toast.success(`${u.nome || u.email} agora é entregador.`)
    return data
  }, [toast])

  const setUserPassword = useCallback(async () => {
    if (!modalPasswordUser) return
    if (!modalPasswordValue || modalPasswordValue.length < 12) {
      toast.error("Senha inválida (mím?nimo 12 caracteres).")
      return
    }
    setSettingPassword(true)
    const { data, error } = await adminService.setPassword(modalPasswordUser.id, modalPasswordValue)
    setSettingPassword(false)
    if (error) {
      console.error("[admin] setPassword:", error)
      toast.error("Falha ao definir senha.")
      return
    }
    setModalPasswordUser(null)
    setModalPasswordValue('')
    toast.success("Senha atualizada com sucesso.")
    await carregar()
  }, [modalPasswordUser, modalPasswordValue, toast, carregar])

  const toggleAtivo = useCallback(async (u) => {
    const { data, error } = await requireSupabase()
      .from('usuarios')
      .update({ ativo: !u.ativo })
      .eq('id', u.id)
      .select()
      .single()
    if (error) {
      toast.error("Falha ao atualizar status.")
      return
    }
    if (data) {
      setUsuarios(prev => prev.map(x => x.id === u.id ? data : x))
    }
    toast.success(data.ativo ? "Usuário ativado." : "Usuário desativado.")
  }, [toast])

  const usuariosFiltrados = useMemo(() => {
    const term = search.toLowerCase().trim()
    if (!term) return usuarios
    return usuarios.filter(u =>
      [u.email, u.nome, PERFIL_LABELS[u.perfil] || u.perfil]
        .some(x => x?.toLowerCase().includes(term))
    )
  }, [usuarios, search])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando usuários</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Administração de Usuários</h2>
          <p className="text-sm text-slate-500 mt-1">
            {usuarios.length} usuário(s) no sistema
          </p>
        </div>
      </div>

      <div className="card p-3 sm:p-4">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder="Buscar por nome, e-mail ou perfil..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
      </div>

      <div className="card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Cadastrar novo usuário</h3>
            <p className="text-sm text-slate-500 mt-1">
              Escolha o perfil. O entregador passa a receber os dados da operação no banco.
            </p>
          </div>
        </div>

        <form onSubmit={criarUsuario} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">E-mail do usuário</label>
            <input
              type="email"
              required
              value={novoUsuarioEmail}
              onChange={e => setNovoUsuarioEmail(e.target.value)}
              placeholder="usuario@empresa.com"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-byd-400 focus:ring-2 focus:ring-byd-200"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Perfil</label>
            <select
              value={novoUsuarioPerfil}
              onChange={e => setNovoUsuarioPerfil(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-byd-400 focus:ring-2 focus:ring-byd-200"
            >
              <option value="entregador">Entregador</option>
              <option value="operador">Operador</option>
              <option value="supervisor">Supervisor</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Senha inicial (12 a 128 caracteres)</label>
            <input
              type="password" minLength={12} maxLength={128} required
              value={novoUsuarioSenha}
              onChange={e => setNovoUsuarioSenha(e.target.value)}
              placeholder="Defina uma senha inicial forte"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-byd-400 focus:ring-2 focus:ring-byd-200"
            />
          </div>
          <button
            type="submit"
            disabled={creatingUser}
            className="btn-primary w-full sm:w-auto justify-center py-2.5 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {creatingUser ? 'Cadastrando' : "Cadastrar usuário"}
          </button>
          <p className="text-xs text-slate-500 sm:col-span-2">
            O usuário receberá um email para confirmar o cadastro e definir a senha.
          </p>
        </form>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
            <UserCog size={16} className="text-emerald-600" />
          </div>
          <div className="flex-1 text-left min-w-0">
            <p className="font-semibold text-slate-800">Usuários do sistema</p>
            <p className="text-xs text-slate-500">Perfis e ativação</p>
          </div>
          <span className="badge bg-slate-100 text-slate-700">{usuarios.length}</span>
        </div>
        <div className="border-t border-slate-100">
          {usuariosFiltrados.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-slate-400">
              Nenhum usuário encontrado.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {usuariosFiltrados.map(u => (
                <div key={u.id} className="px-5 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-byd-400 to-byd-600 flex items-center justify-center text-white font-medium text-sm flex-shrink-0">
                    {(u.nome || u.email || '?').split(" ").slice(0, 2).map(n => n[0]).join('').toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{u.nome || u.email}</p>
                    <p className="text-xs text-slate-500 truncate">{u.email}</p>
                  </div>
                  <span className={`badge border ${badgePerfilClass(u.perfil)}`}>
                    {PERFIL_LABELS[u.perfil] || u.perfil}
                  </span>
                  <span className={`badge border ${u.ativo ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-red-100 text-red-700 border-red-200"}`}>
                    {u.ativo ? 'Ativo' : 'Inativo'}
                  </span>
                  {u.perfil !== 'operador' && (
                    <button
                      onClick={() => setConfirmPromover(u)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-byd-50 hover:text-byd-600 transition-colors"
                      aria-label="Promover a operador"
                      title="Promover a operador"
                    >
                      <UserCheck size={14} />
                    </button>
                  )}
                  {u.perfil !== 'supervisor' && (
                    <button
                      onClick={() => tornarSupervisor(u)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-600 transition-colors"
                      aria-label="Definir como supervisor"
                      title="Definir como supervisor"
                    >
                      <ClipboardCheck size={14} />
                    </button>
                  )}
                  {u.perfil !== 'entregador' && (
                    <button
                      onClick={() => tornarEntregador(u)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-violet-50 hover:text-violet-600 transition-colors"
                      aria-label="Definir como entregador"
                      title="Definir como entregador"
                    >
                      <Truck size={14} />
                    </button>
                  )}
                  <button
                    onClick={() => { setModalPasswordUser(u); setModalPasswordValue('') }}
                    className="p-2 rounded-lg text-slate-500 hover:bg-slate-50 hover:text-slate-600 transition-colors"
                    title="Definir senha"
                  >
                    <Key size={14} />
                  </button>
                  <button
                    onClick={() => toggleAtivo(u)}
                    className={`p-2 rounded-lg transition-colors ${u.ativo ? "text-slate-500 hover:bg-red-50 hover:text-red-500" : "text-slate-500 hover:bg-emerald-50 hover:text-emerald-500"}`}
                    aria-label={u.ativo ? 'Desativar' : 'Ativar'}
                    title={u.ativo ? 'Desativar' : 'Ativar'}
                  >
                    {u.ativo ? <ShieldOff size={14} /> : <Shield size={14} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={!!modalPasswordUser} onClose={() => setModalPasswordUser(null)} title={modalPasswordUser ? `Definir senha para ${modalPasswordUser.email || modalPasswordUser.nome}` : "Definir senha"} size="sm">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Nova senha</label>
            <input
              type="password" minLength={12} maxLength={128} required
              value={modalPasswordValue}
              onChange={e => setModalPasswordValue(e.target.value)}
              placeholder="Mím?nimo 12 caracteres"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-byd-400 focus:ring-2 focus:ring-byd-200"
            />
            <p className="text-xs text-slate-500 mt-1">O admin pode definir a senha, o usuário não verá a senha atual.</p>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button onClick={() => setModalPasswordUser(null)} className="btn-secondary">Cancelar</button>
            <button onClick={setUserPassword} disabled={settingPassword} className="btn-primary">
              {settingPassword ? 'Definindo' : "Definir senha"}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={!!confirmPromover} onClose={() => setConfirmPromover(null)} title="Promover a operador" size="sm">
        <p className="text-sm text-slate-600 mb-4">
          Promover <strong className="text-slate-800">{confirmPromover?.nome || confirmPromover?.email}</strong> a operador?
          O usuário ganhará acesso ao Dashboard e painéis administrativos.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirmPromover(null)} className="btn-secondary">Cancelar</button>
          <button onClick={() => promover(confirmPromover.email)} className="btn-primary">
            <UserCheck size={14} /> Promover
          </button>
        </div>
      </Modal>
    </div>
  )
}
