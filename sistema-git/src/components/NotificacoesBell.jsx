import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, Check, CheckCheck, Loader2, X } from 'lucide-react'
import * as notificacoesService from '../services/notificacoes'

function isTabelaAusente(error) {
  const msg = `${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`
  return /notificacoes/i.test(msg) && (/schema cache/i.test(msg) || /could not find the table/i.test(msg) || /does not exist/i.test(msg))
}

function rotuloEscopo(escopo) {
  if (escopo === 'individual') return 'Individual'
  if (escopo === 'todos_entregadores') return 'Entregadores'
  if (escopo === 'todos_operadores') return 'Operadores'
  if (escopo === 'todos') return "Todo o sistema"
  return 'Geral'
}


export default function NotificacoesBell({ user, onOpenPage }) {
  const [open, setOpen] = useState(false)
  const [lista, setLista] = useState([])
  const [loading, setLoading] = useState(false)
  const [erroTabela, setErroTabela] = useState(false)
  const rootRef = useRef(null)

  const carregar = useCallback(async () => {
    if (!user?.id) return
    setLoading(true)
    const { data, error } = await notificacoesService.listarParaUsuario({
      userId: user.id,
      perfil: user.perfil,
      pageSize: 20,
    })
    if (error) {
      setErroTabela(isTabelaAusente(error))
      setLista([])
    } else {
      setErroTabela(false)
      setLista(data || [])
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    if (!user?.id) return
    carregar()
    const interval = setInterval(carregar, 30 * 1000)
    return () => clearInterval(interval)
  }, [user?.id, carregar])

  useEffect(() => {
    if (!open) return
    carregar()
  }, [open, carregar])

  useEffect(() => {
    if (!open) return
    const onClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const naoLidas = lista.filter((n) => !n.lida).length

  const marcarLida = useCallback(async (id) => {
    const { error } = await notificacoesService.marcarLida(id)
    if (error) return
    setLista((prev) => prev.map((x) => (x.id === id ? { ...x, lida: true } : x)))
  }, [])

  const marcarTodas = useCallback(async () => {
    if (!user?.id || naoLidas === 0) return
    const { error } = await notificacoesService.marcarTodasLidas({
      userId: user.id,
      perfil: user.perfil,
    })
    if (error) return
    setLista((prev) => prev.map((x) => ({ ...x, lida: true })))
  }, [user, naoLidas])

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-byd-300 dark:text-neutral-300 dark:hover:bg-neutral-900"
        aria-label="Notificações"
        aria-expanded={open}
      >
        <Bell size={20} />
        {naoLidas > 0 && (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-accent-500 text-white text-[10px] font-bold flex items-center justify-center">
            {naoLidas > 9 ? '9+' : naoLidas}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[min(100vw-2rem,22rem)] rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden dark:bg-neutral-950 dark:border-neutral-800">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-slate-200 dark:border-neutral-800">
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-neutral-100">Notificações</p>
              <p className="text-[11px] text-slate-500">
                {naoLidas > 0 ? `${naoLidas} não lida(s)` : "Tudo em dia"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {naoLidas > 0 && (
                <button
                  type="button"
                  onClick={marcarTodas}
                  className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-900"
                  title="Marcar todas como lidas"
                >
                  <CheckCheck size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-900"
                aria-label="Fechar"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-slate-400 text-sm">
                <Loader2 size={16} className="animate-spin" /> Carregando
              </div>
            ) : erroTabela ? (
              <div className="p-4 text-xs text-amber-800 bg-amber-50">
                Tabela de notificações ainda não existe no banco. Rode o SQL de criação no Supabase.
              </div>
            ) : lista.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Nenhuma notificação.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-neutral-800">
                {lista.map((n) => (
                  <li key={n.id} className={`px-3 py-3 ${n.lida ? '' : "bg-byd-50/40 dark:bg-byd-900/10"}`}>
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-neutral-100 flex items-center gap-2">
                          {!n.lida && <span className="w-1.5 h-1.5 rounded-full bg-byd-500 flex-shrink-0" />}
                          <span className="truncate">{n.titulo}</span>
                        </p>
                        {n.corpo && (
                          <p className="text-xs text-slate-600 dark:text-neutral-400 mt-0.5 line-clamp-2">{n.corpo}</p>
                        )}
                        <p className="text-[10px] text-slate-400 mt-1">
                          {new Date(n.created_at).toLocaleString('pt-BR')}  {rotuloEscopo(n.escopo)}
                        </p>
                      </div>
                      {!n.lida && (
                        <button
                          type="button"
                          onClick={() => marcarLida(n.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-900 flex-shrink-0"
                          title="Marcar como lida"
                        >
                          <Check size={14} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {typeof onOpenPage === 'function' && (
            <div className="border-t border-slate-200 dark:border-neutral-800 p-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onOpenPage('notificacoes')
                }}
                className="w-full text-center text-xs font-medium text-byd-600 hover:text-byd-700 py-1.5"
              >
                Ver todas / enviar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
