import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Loader2, ShieldCheck, ShieldOff, Save, RotateCcw, Lock } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { requireSupabase } from '../lib/supabase'
import { isAdminUser } from '../utils/roles'
import * as adminService from '../services/admin'
import { PERMISSOES, normalizarPermissoes, permissoesPadrao, permissoesPadraoPorPerfil } from '../utils/permissoes'

const PERFIL_LABELS = {
  operador: 'Operador',
  entregador: 'Entregador',
  supervisor: 'Supervisor',
}

export default function AdminPermissoes() {
  const toast = useToast()
  const [usuarios, setUsuarios] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState([])                                 
  const [padraoPerfil, setPadraoPerfil] = useState([])                                          
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await requireSupabase()
        .from('usuarios')
        .select("id, email, nome, perfil, nivel, ativo, permissoes")
        .order('nome', { ascending: true })
      if (error) {
        console.error("[admin permissoes] usuarios:", error)
        setUsuarios([])
      } else {
        setUsuarios(data || [])
      }
    } catch (e) {
      console.error("[admin permissoes] offline:", e)
      setUsuarios([])
    }
    setLoading(false)
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const usuariosFiltrados = useMemo(() => {
    const term = search.toLowerCase().trim()
    if (!term) return usuarios
    return usuarios.filter(u =>
      [u.email, u.nome, PERFIL_LABELS[u.perfil] || u.perfil]
        .some(x => x?.toLowerCase().includes(term))
    )
  }, [usuarios, search])

  const selecionado = useMemo(
    () => usuarios.find(u => u.id === selectedId) || null,
    [usuarios, selectedId],
  )

  useEffect(() => {
    if (!selecionado) { setDraft([]); setPadraoPerfil([]); return }
    const padrao = permissoesPadraoPorPerfil(selecionado.perfil)
    setPadraoPerfil([])

    const banco = normalizarPermissoes(selecionado.permissoes)
    const merged = banco
    setDraft(merged)
  }, [selecionado?.id, selecionado?.permissoes, selecionado?.perfil])

  const togglePerm = useCallback((chave) => {

    if (padraoPerfil.includes(chave)) return
    setDraft(prev => prev.includes(chave) ? prev.filter(k => k !== chave) : [...prev, chave])
  }, [padraoPerfil])

  const concederTodas = useCallback(() => setDraft(permissoesPadraoPorPerfil(selecionado?.perfil)), [selecionado])
  const bloquearTodas = useCallback(() => setDraft([]), [padraoPerfil])
  const restaurarOrigem = useCallback(() => {
    if (!selecionado) return
    setDraft(normalizarPermissoes(selecionado.permissoes))
  }, [selecionado, padraoPerfil])

  const salvar = useCallback(async () => {
    if (!selecionado) return
    setSalvando(true)
    const { data, error } = await adminService.definirPermissoes(selecionado.id, draft)
    setSalvando(false)
    if (error) {
      toast.error(error.message || "Falha ao salvar permissões.")
      return
    }
    if (data) {
      setUsuarios(prev => prev.map(u => u.id === selecionado.id ? { ...u, permissoes: draft } : u))
    }
    toast.success(`Permissões de ${selecionado.nome || selecionado.email} atualizadas.`)
  }, [selecionado, draft, toast])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <ShieldCheck size={22} className="text-byd-500" />
          Permissões de Usuários
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Defina o que cada operador/supervisor pode ou não fazer. Admin sempre tem acesso total.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {}
        <div className="card overflow-hidden lg:col-span-5">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 bg-slate-50">
            <Search size={14} className="text-slate-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar usuário..."
              className="bg-transparent border-0 outline-none text-sm flex-1"
            />
          </div>
          <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
            {usuariosFiltrados.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-slate-400">
                Nenhum usuário encontrado.
              </div>
            )}
            {usuariosFiltrados.map(u => {
              const ativo = u.id === selectedId
              const isAdm = isAdminUser(u)
              return (
                <button
                  key={u.id}
                  onClick={() => setSelectedId(u.id)}
                  className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
                    ativo ? 'bg-byd-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-byd-400 to-byd-600 flex items-center justify-center text-white text-xs font-medium">
                    {(u.nome || u.email || '?').split(" ").slice(0, 2).map(n => n[0]).join('').toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{u.nome || u.email}</p>
                    <p className="text-xs text-slate-500 truncate">{u.email}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="badge bg-slate-100 text-slate-700 text-[10px]">
                      {PERFIL_LABELS[u.perfil] || u.perfil}
                    </span>
                    {isAdm ? (
                      <span className="badge bg-byd-100 text-byd-700 text-[10px] border border-byd-200">
                        admin
                      </span>
                    ) : !u.ativo ? (
                      <span className="badge bg-red-100 text-red-700 text-[10px]">inativo</span>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {}
        <div className="card p-5 lg:col-span-7">
          {!selecionado ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Lock size={36} className="mb-3" />
              <p className="text-sm">Selecione um usuário para gerenciar permissões.</p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-800 truncate">
                    {selecionado.nome || selecionado.email}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{selecionado.email}</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <span className="badge bg-slate-100 text-slate-700">
                      {PERFIL_LABELS[selecionado.perfil] || selecionado.perfil}
                    </span>
                    {isAdminUser(selecionado) ? (
                      <span className="badge bg-byd-100 text-byd-700 border border-byd-200">
                        <ShieldCheck size={12} /> Admin (total)
                      </span>
                    ) : (
                      <span className={`badge border ${draft.length > 0 ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
                        {draft.length > 0 ? <><ShieldCheck size={12} /> {draft.length} liberadas</> : <><ShieldOff size={12} /> Bloqueado</>}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isAdminUser(selecionado) ? (
                <div className="mt-4 p-4 bg-byd-50 border border-byd-200 rounded-lg text-sm text-byd-800">
                  Administradores têm acesso total por definição. As permissões abaixo não se aplicam.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2 my-4">
                    <button onClick={concederTodas} className="btn-secondary text-xs">
                      <ShieldCheck size={14} /> Liberar todas
                    </button>
                    <button onClick={bloquearTodas} className="btn-secondary text-xs">
                      <ShieldOff size={14} /> Bloquear todas
                    </button>
                    <button onClick={restaurarOrigem} className="btn-secondary text-xs">
                      <RotateCcw size={14} /> Restaurar
                    </button>
                  </div>

                  {PERMISSOES.filter(p => !padraoPerfil.includes(p.key)).length === 0 ? (
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-500 text-center">
                      Todas as permissões deste perfil são fixas por definição. Nenhuma permissão adicional pode ser concedida.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {PERMISSOES.filter(p => !padraoPerfil.includes(p.key)).map(p => {
                        const checked = draft.includes(p.key)
                        return (
                          <label
                            key={p.key}
                            className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                              checked
                                ? "bg-emerald-50 border-emerald-200"
                                : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePerm(p.key)}
                              className="mt-0.5 w-4 h-4 accent-byd-500"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800">{p.label}</p>
                              <p className="text-[11px] text-slate-500 font-mono">{p.key}</p>
                            </div>
                            {checked ? (
                              <ShieldCheck size={16} className="text-emerald-600 flex-shrink-0" />
                            ) : (
                              <ShieldOff size={16} className="text-slate-400 flex-shrink-0" />
                            )}
                          </label>
                        )
                      })}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 mt-5 pt-4 border-t border-slate-100">
                    <button
                      onClick={restaurarOrigem}
                      className="btn-secondary"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={salvar}
                      disabled={salvando}
                      className="btn-primary"
                    >
                      <Save size={14} />
                      {salvando ? 'Salvando' : "Salvar permissões"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
