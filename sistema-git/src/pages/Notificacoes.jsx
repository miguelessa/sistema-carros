import { useEffect, useState, useCallback } from 'react'
import { BellRing, Check, CheckCheck, Send, Loader2, Users, Truck, Globe, AlertCircle, Copy, Check as CheckIcon, Trash2, CheckSquare, X } from 'lucide-react'
import Modal from '../components/Modal'
import { useToast } from '../context/ToastContext'
import { isAdminUser, isStaffUser } from '../utils/roles'
import { sanitizeForm, sanitizeString } from '../utils/sanitize'
import * as notificacoesService from '../services/notificacoes'
import * as adminService from '../services/admin'
import { requireSupabase, supabaseConfigured } from '../lib/supabase'

const SQL_CRIAR_TABELA = '-- Aplique os scripts versionados em supabase/ na ordem indicada no README. N?o crie policies alternativas por esta tela.'

const ALVOS = [
  {
    id: 'todos',
    label: "Todo o sistema",
    hint: "Operadores e entregadores",
    icon: Globe,
  },
  {
    id: 'todos_operadores',
    label: "Só operadores",
    hint: "Grupo de operadores",
    icon: Users,
  },
  {
    id: 'todos_entregadores',
    label: "Só entregadores",
    hint: "Grupo de entregadores",
    icon: Truck,
  },
]

function rotuloEscopo(escopo) {
  if (escopo === 'individual') return 'individual'
  if (escopo === 'todos_entregadores') return 'entregadores'
  if (escopo === 'todos_operadores') return 'operadores'
  if (escopo === 'todos') return "todo o sistema"
  return escopo || ''
}

function isParSistema(a, b) {
  return (
    (a === 'todos_operadores' && b === 'todos_entregadores') ||
    (a === 'todos_entregadores' && b === 'todos_operadores')
  )
}


function agruparNotificacoes(rows) {
  const used = new Set()
  const grouped = []
  for (const a of rows) {
    if (used.has(a.id)) continue
    const pair = rows.find((b) =>
      !used.has(b.id) &&
      b.id !== a.id &&
      a.titulo === b.titulo &&
      (a.corpo || '') === (b.corpo || '') &&
      Math.abs(new Date(a.created_at) - new Date(b.created_at)) < 8000 &&
      isParSistema(a.escopo, b.escopo)
    )
    if (pair) {
      used.add(a.id)
      used.add(pair.id)
      grouped.push({
        ...a,
        escopo: 'todos',
        ids: [a.id, pair.id],
      })
    } else {
      used.add(a.id)
      grouped.push({ ...a, ids: [a.id] })
    }
  }
  return grouped
}

function isTabelaAusente(error) {
  const msg = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`
  return /notificacoes/i.test(msg) && (/schema cache/i.test(msg) || /could not find the table/i.test(msg) || /does not exist/i.test(msg))
}


export default function Notificacoes({ user }) {
  const toast = useToast()
  const isAdmin = isAdminUser(user)
  const [lista, setLista] = useState([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [tabelaAusente, setTabelaAusente] = useState(false)
  const [copied, setCopied] = useState(false)
  const [form, setForm] = useState({
    titulo: '',
    corpo: '',
    alvo: 'todos',
  })
  const [selecionadas, setSelecionadas] = useState(() => new Set())
  const [modoSelecao, setModoSelecao] = useState(false)
  const [confirmDeleteIds, setConfirmDeleteIds] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const carregar = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    const { data, error } = isAdmin
      ? await notificacoesService.listarTodas()
      : await notificacoesService.listarParaUsuario({
          userId: user.id,
          perfil: user.perfil,
        })
    if (error) {
      if (isTabelaAusente(error)) {
        setTabelaAusente(true)
      } else {
        toast.error(error.message)
      }
      setLista([])
    } else {
      setTabelaAusente(false)
      const rows = data || []
      setLista(isAdmin ? agruparNotificacoes(rows) : rows)
      setSelecionadas(prev => {
        const ids = new Set(rows.map(n => n.id))
        return new Set([...prev].filter(id => ids.has(id)))
      })
    }
    setLoading(false)
  }, [user, toast, isAdmin])

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    if (!user?.id || tabelaAusente) return
    const interval = setInterval(carregar, 30 * 1000)
    return () => clearInterval(interval)
  }, [user, carregar, tabelaAusente])

  useEffect(() => {
    if (!user?.id || !supabaseConfigured || tabelaAusente) return

    const supabase = requireSupabase()
    const channel = supabase.channel(`notificacoes:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notificacoes' }, (payload) => {
        const noticia = payload.new || payload.old
        const shouldInclude = isAdmin || (
          noticia && (
            noticia.escopo === 'todos' ||
            noticia.usuario_id === user.id ||
            (noticia.escopo === 'todos_entregadores' && !isStaffUser(user)) ||
            (noticia.escopo === 'todos_operadores' && isStaffUser(user))
          )
        )

        if (!shouldInclude) return
        carregar()
        if (payload.eventType === 'INSERT' && !isAdmin) {
          toast.success("Nova notificação recebida.")
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [carregar, toast, user?.id, user?.perfil, tabelaAusente, isAdmin])

  const naoLidas = lista.filter(n => !n.lida).length

  const marcarLida = useCallback(async (id) => {
    const { error } = await notificacoesService.marcarLida(id)
    if (error) {
      toast.error(isTabelaAusente(error) ? "Tabela de notificações ainda não existe no banco." : "Falha ao marcar como lida.")
      return
    }
    setLista(prev => prev.map(x => x.id === id ? { ...x, lida: true } : x))
  }, [toast])

  const marcarTodasLidas = useCallback(async () => {
    if (naoLidas === 0) return
    const { error } = await notificacoesService.marcarTodasLidas({
      userId: user.id,
      perfil: user.perfil,
    })
    if (error) {
      toast.error(isTabelaAusente(error) ? "Tabela de notificações ainda não existe no banco." : "Falha ao marcar todas como lidas.")
      return
    }
    setLista(prev => prev.map(x => ({ ...x, lida: true })))
    toast.success(`${naoLidas} notificação(es) marcada(s) como lida(s).`)
  }, [naoLidas, user, toast])

  const entrarModoSelecao = useCallback(() => {
    setModoSelecao(true)
    setSelecionadas(new Set())
  }, [])

  const sairModoSelecao = useCallback(() => {
    setModoSelecao(false)
    setSelecionadas(new Set())
  }, [])

  const toggleSelecionada = useCallback((id) => {
    setSelecionadas(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleTodas = useCallback(() => {
    setSelecionadas(prev => {
      if (lista.length > 0 && lista.every(n => prev.has(n.id))) return new Set()
      return new Set(lista.map(n => n.id))
    })
  }, [lista])

  const pedirExclusao = useCallback((ids) => {
    const clean = [...new Set((ids || []).filter(Boolean))]
    if (clean.length === 0) return
    setConfirmDeleteIds(clean)
  }, [])

  const confirmarExclusao = useCallback(async () => {
    if (!isAdmin || !confirmDeleteIds?.length) return
    setDeleting(true)
    const { error } = await notificacoesService.removerVarias(confirmDeleteIds)
    setDeleting(false)
    if (error) {
      toast.error(isTabelaAusente(error)
        ? "Tabela de notificações ainda não existe no banco."
        : (error.message || "Falha ao apagar notificação."))
      return
    }
    const ids = new Set(confirmDeleteIds)
    setLista(prev => prev.filter(n => !ids.has(n.id)))
    setSelecionadas(prev => new Set([...prev].filter(id => !ids.has(id))))
    setConfirmDeleteIds(null)
    toast.success(confirmDeleteIds.length === 1
      ? "Notificação apagada."
      : `${confirmDeleteIds.length} notificações apagadas.`)
    if (lista.filter(n => !ids.has(n.id)).length === 0) {
      setModoSelecao(false)
      setSelecionadas(new Set())
    }
  }, [isAdmin, confirmDeleteIds, toast, lista])

  const todasSelecionadas = lista.length > 0 && lista.every(n => selecionadas.has(n.id))

  const copiarSql = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(SQL_CRIAR_TABELA)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Não foi possível copiar o SQL.")
    }
  }, [toast])

  const enviar = useCallback(async (e) => {
    e.preventDefault()
    if (!isAdmin || sending) return

    const payload = sanitizeForm({
      titulo: sanitizeString(form.titulo, 80),
      corpo: sanitizeString(form.corpo, 500),
      alvo: form.alvo,
    }, 500)

    if (!payload.titulo) {
      toast.error("Informe o título da notificação.")
      return
    }

    setSending(true)
    const { data, error } = await adminService.enviarNotificacao(payload)
    setSending(false)

    if (error) {
      if (isTabelaAusente(error)) {
        setTabelaAusente(true)
        toast.error("A tabela public.notificacoes ainda não existe. Rode o SQL abaixo.")
      } else {
        toast.error(error.message || "Falha ao enviar notificação.")
      }
      return
    }

    const destino =
      payload.alvo === 'todos' ? "todo o sistema"
        : payload.alvo === 'todos_operadores' ? 'operadores'
          : 'entregadores'

    toast.success(`Notificação enviada para ${destino}.`)
    setForm({ titulo: '', corpo: '', alvo: 'todos' })
    carregar()
    return data
  }, [form, isAdmin, toast, carregar, sending])

  if (tabelaAusente) {
    return (
      <div className="space-y-4 tab-enter">
        <header className="flex items-center gap-2">
          <BellRing size={18} className="text-byd-500" />
          <h2 className="text-lg font-semibold text-slate-800">Notificações</h2>
        </header>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 space-y-3">
          <div className="flex items-start gap-2">
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-semibold">A tabela <code>public.notificacoes</code> não existe no Supabase.</p>
              <p className="text-xs mt-1 text-amber-800">
                Rode o SQL abaixo no SQL Editor e depois clique em Tentar de novo.
              </p>
            </div>
          </div>

          <ol className="list-decimal list-inside text-xs text-amber-800 space-y-1">
            <li>Abra o SQL Editor do projeto</li>
            <li>Cole o SQL e clique em Run</li>
            <li>Volte aqui e atualize</li>
          </ol>

          <a
            href="https://supabase.com/dashboard/project/seu-projeto/sql/new"
            target="_blank"
            rel="noreferrer"
            className="inline-flex text-byd-700 underline font-medium text-xs"
          >
            Abrir SQL Editor
          </a>

          <div className="relative">
            <pre className="max-h-56 overflow-auto rounded-md bg-slate-900 text-slate-100 p-3 text-[10px] leading-relaxed whitespace-pre-wrap">
              {SQL_CRIAR_TABELA}
            </pre>
            <button
              type="button"
              onClick={copiarSql}
              className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[10px] text-white hover:bg-white/20"
            >
              {copied ? <CheckIcon size={12} /> : <Copy size={12} />}
              {copied ? 'Copiado' : "Copiar SQL"}
            </button>
          </div>

          <button type="button" onClick={carregar} className="btn-primary text-xs">
            {loading ? <Loader2 size={14} className="animate-spin" /> : null}
            Tentar de novo
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <BellRing size={18} className="text-byd-500" />
          <h2 className="text-lg font-semibold text-slate-800">Notificações</h2>
          {naoLidas > 0 && (
            <span className="badge bg-byd-500 text-white">{naoLidas} nova(s)</span>
          )}
        </div>
        {naoLidas > 0 && (
          <button onClick={marcarTodasLidas} className="btn-secondary text-xs">
            <CheckCheck size={14} /> Marcar todas como lidas
          </button>
        )}
      </header>

      {isAdmin && (
        <section className="card p-4 space-y-4">
          <div>
            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
              <Send size={16} className="text-byd-500" />
              Enviar notificação
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Dispare para todo o sistema ou só para um grupo (operadores / entregadores).
            </p>
          </div>

          <form onSubmit={enviar} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Título *</label>
              <input
                required
                value={form.titulo}
                onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))}
                className="input"
                placeholder="Ex.: Manutenção do sistema amanhã"
                maxLength={80}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Mensagem</label>
              <textarea
                value={form.corpo}
                onChange={e => setForm(f => ({ ...f, corpo: e.target.value }))}
                className="input min-h-[90px]"
                placeholder="Detalhes da notificação (opcional)"
                maxLength={500}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-2">Destinatários</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ALVOS.map((alvo) => {
                  const Icon = alvo.icon
                  const ativo = form.alvo === alvo.id
                  return (
                    <button
                      key={alvo.id}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, alvo: alvo.id }))}
                      className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        ativo
                          ? "border-byd-400 bg-byd-50 text-byd-800"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <Icon size={16} className={`mt-0.5 flex-shrink-0 ${ativo ? 'text-byd-600' : 'text-slate-400'}`} />
                      <span>
                        <span className="block text-sm font-medium">{alvo.label}</span>
                        <span className="block text-[11px] opacity-70">{alvo.hint}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button type="submit" disabled={sending} className="btn-primary">
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                {sending ? 'Enviando' : "Enviar notificação"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h3 className="font-semibold text-slate-800 text-sm">
            {isAdmin ? "Notificações enviadas" : "Caixa de entrada"}
          </h3>
          {isAdmin && lista.length > 0 && (
            modoSelecao ? (
              <div className="flex items-center gap-2">
                <button type="button" onClick={toggleTodas} className="btn-secondary text-xs">
                  {todasSelecionadas ? "Limpar seleção" : "Selecionar todas"}
                </button>
                <button
                  type="button"
                  disabled={selecionadas.size === 0}
                  onClick={() => pedirExclusao(
                    lista.filter(n => selecionadas.has(n.id)).flatMap(n => n.ids || [n.id])
                  )}
                  className="btn-danger text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2 size={14} />
                  Apagar{selecionadas.size > 0 ? ` (${selecionadas.size})` : ''}
                </button>
                <button type="button" onClick={sairModoSelecao} className="btn-ghost text-xs">
                  <X size={14} /> Cancelar
                </button>
              </div>
            ) : (
              <button type="button" onClick={entrarModoSelecao} className="btn-secondary text-xs">
                <CheckSquare size={14} /> Selecionar para excluir
              </button>
            )
          )}
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Carregando</p>
        ) : lista.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">
            Nenhuma notificação no momento.
          </div>
        ) : (
          <div className="card divide-y divide-slate-200">
            {lista.map(n => (
              <article
                key={n.id}
                onClick={() => { if (modoSelecao) toggleSelecionada(n.id) }}
                className={`p-4 ${n.lida ? '' : 'bg-byd-50/30'} ${modoSelecao && selecionadas.has(n.id) ? 'bg-red-50/40' : ''} ${modoSelecao ? 'cursor-pointer' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  {isAdmin && modoSelecao && (
                    <label className="mt-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selecionadas.has(n.id)}
                        onChange={() => toggleSelecionada(n.id)}
                        className="h-4 w-4 rounded border-slate-300 text-byd-600 focus:ring-byd-400"
                        aria-label={`Selecionar ${n.titulo}`}
                      />
                    </label>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm text-slate-800 flex items-center gap-2">
                      {!n.lida && <span className="w-1.5 h-1.5 rounded-full bg-byd-500 flex-shrink-0" />}
                      {n.titulo}
                    </p>
                    {n.corpo && <p className="text-xs text-slate-600 mt-1">{n.corpo}</p>}
                    <p className="text-[11px] text-slate-400 mt-1">
                      {new Date(n.created_at).toLocaleString('pt-BR')}
                      {"  "}
                      {rotuloEscopo(n.escopo)}
                    </p>
                  </div>
                  {!n.lida && !modoSelecao && (
                    <button
                      onClick={() => marcarLida(n.id)}
                      className="btn-ghost text-xs flex-shrink-0"
                      title="Marcar como lida"
                    >
                      <Check size={14} /> Lida
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={!!confirmDeleteIds}
        onClose={() => !deleting && setConfirmDeleteIds(null)}
        title="Apagar notificação"
        size="sm"
      >
        <p className="text-sm text-slate-600 mb-4">
          {confirmDeleteIds?.length === 1
            ? "Apagar esta notificação? Ela sumirá para todos os destinatários."
            : `Apagar ${confirmDeleteIds?.length} notificações? Elas sumirão para todos os destinatários.`}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteIds(null)}
            disabled={deleting}
            className="btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmarExclusao}
            disabled={deleting}
            className="btn-danger"
          >
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            {deleting ? 'Apagando' : 'Apagar'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
