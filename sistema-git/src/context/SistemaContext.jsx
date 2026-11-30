import { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react'
import { useAuth } from './AuthContext.jsx'
import * as logsService from '../services/logs.js'
import * as solicitacoesService from '../services/solicitacoes.js'
import { useToast } from './ToastContext.jsx'
import { JANELA_RETENCAO_MS } from '../utils/logger.js'
import { exportarLogsCSV } from '../utils/logger.js'

let _ipCache = null
async function fetchClientIp() {
  if (_ipCache !== null) return _ipCache
  try {
    const res = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' })
    if (!res.ok) return (_ipCache = null)
    const j = await res.json()
    _ipCache = j?.ip || null
  } catch {
    _ipCache = null
  }
  return _ipCache
}

function comIp(detalhes, ip) {
  if (!ip) return detalhes
  if (detalhes == null) return { ip }
  if (typeof detalhes === 'string') return { texto: detalhes, ip }
  if (typeof detalhes === 'object') return { ...detalhes, ip }
  return detalhes
}



const SistemaContext = createContext(null)

export function SistemaProvider({ children, currentUser }) {
  const { profile } = useAuth()
  const toast = useToast()

  const [logs, setLogs] = useState([])
  const [solicitacoes, setSolicitacoes] = useState([])
  const [ultimaRotacao, setUltimaRotacao] = useState(() => new Date().toISOString())
  const [loading, setLoading] = useState(false)

  const userId = currentUser?.id ?? null

  const carregar = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    try {
      const [logsRes, solsRes] = await Promise.all([
        logsService.listar({ pageSize: 500 }),
        solicitacoesService.listar({ pageSize: 500 }),
      ])
      if (logsRes.error) {
        console.error("[sistema] erro logs:", logsRes.error)
      } else {

        setLogs((logsRes.data || []).map(toLogUI))
      }
      if (solsRes.error) {
        console.error("[sistema] erro solicitações:", solsRes.error)
      } else {
        setSolicitacoes((solsRes.data || []).map(toSolicitacaoUI))
      }
    } finally {
      setLoading(false)
    }
  }, [userId])


  const carregouRef = useRef(false)
  useEffect(() => {
    if (carregouRef.current || !userId) return
    carregouRef.current = true
    carregar()
  }, [userId, carregar])

  const logAction = useCallback(async (entrada) => {
    const ip = await fetchClientIp()
    const payload = {
      ...entrada,
      usuarioId: currentUser?.id,
      usuarioNome: profile?.nome || currentUser?.email || '',
      detalhes: comIp(entrada.detalhes, ip),
    }
    const { data, error } = await logsService.registrar(payload)
    if (error) {
      console.error("[sistema] logAction falhou:", error)
      return null
    }
    if (data) setLogs(prev => [toLogUI(data), ...prev])
    return data
  }, [currentUser, profile])

  const addSolicitacao = useCallback(async (s) => {
    const { data, error } = await solicitacoesService.criar(s, { solicitanteId: currentUser?.id })
    if (error) {
      toast.error("Falha ao enviar solicitação.")
      return null
    }
    if (data) {
      const ui = toSolicitacaoUI(data)
      setSolicitacoes(prev => [ui, ...prev])
      toast.success("Solicitação enviada.")
      const ip = await fetchClientIp()

      logsService.registrar({
        tipo: 'solicitacao',
        acao: 'criar',
        recurso: "Solicitação",
        recursoId: data.id,
        detalhes: comIp(`${ui.tipo}  chassi ${ui.chassi || ''}  vendedor ${ui.vendedor || ''}`, ip),
        usuarioId: currentUser?.id,
        usuarioNome: profile?.nome || currentUser?.email,
      })
    }
    return data
  }, [currentUser, profile, toast])

  const resolveSolicitacao = useCallback(async (id, decisao, justificativa) => {
    const { data, error } = await solicitacoesService.resolver(id, decisao, justificativa)
    if (error) {
      console.error("[sistema] resolveSolicitacao falhou:", error)
      toast.error("Falha ao resolver solicitação.")
      return
    }
    if (data) {
      setSolicitacoes(prev => prev.map(s => s.id === id ? toSolicitacaoUI(data) : s))
      const ip = await fetchClientIp()
      logsService.registrar({
        tipo: 'solicitacao',
        acao: decisao === 'aprovado' ? 'aprovar_solicitacao' : 'rejeitar_solicitacao',
        recurso: "Solicitação",
        recursoId: id,
        detalhes: comIp(justificativa || '', ip),
        usuarioId: currentUser?.id,
        usuarioNome: profile?.nome || currentUser?.email,
      })
    }
  }, [currentUser, profile, toast])



  const rotacionarLogs = useCallback(() => {
    setLogs(prev => {
      if (prev.length === 0) return prev
      const oldest = prev[0]
      const idade = Date.now() - new Date(oldest.timestamp).getTime()
      if (idade >= JANELA_RETENCAO_MS) {

        exportarLogsCSV(prev)
        setUltimaRotacao(new Date().toISOString())
        return []
      }
      return prev
    })
  }, [])

  useEffect(() => {
    const interval = setInterval(rotacionarLogs, 30 * 60 * 1000)
    return () => clearInterval(interval)
  }, [rotacionarLogs])




  useEffect(() => {
    if (!userId) return
    let inFlight = false
    let disposed = false
    const interval = setInterval(async () => {
      if (document.hidden || inFlight || disposed) return
      inFlight = true
      try {
        const [logsRes, solsRes] = await Promise.all([
          logsService.listar({ pageSize: 500 }),
          solicitacoesService.listar({ pageSize: 500 }),
        ])
        if (disposed) return
        if (!logsRes.error && logsRes.data) {
          setLogs(prev => {
            const incoming = (logsRes.data || []).map(toLogUI)
            const known = new Set(prev.map(l => l.id))
            const fresh = incoming.filter(l => !known.has(l.id))
            if (fresh.length === 0 && incoming.length === prev.length) return prev

            return [...fresh, ...prev]
          })
        }
        if (!solsRes.error && solsRes.data) {
          setSolicitacoes(prev => {
            const incoming = (solsRes.data || []).map(toSolicitacaoUI)
            const known = new Set(prev.map(s => s.id))
            const fresh = incoming.filter(s => !known.has(s.id))
            if (fresh.length === 0 && incoming.length === prev.length) return prev
            return [...fresh, ...prev]
          })
        }
      } catch (e) {

        console.warn("[sistema] polling falhou:", e)
      } finally {
        inFlight = false
      }
    }, 30 * 1000)
    return () => { disposed = true; clearInterval(interval) }
  }, [userId])

  const value = useMemo(() => ({
    logs,
    setLogs,
    solicitacoes,
    ultimaRotacao,
    loading,
    recarregar: carregar,
    logAction,
    addSolicitacao,
    resolveSolicitacao,
    rotacionarLogs,
  }), [logs, solicitacoes, ultimaRotacao, loading, carregar, logAction, addSolicitacao, resolveSolicitacao, rotacionarLogs])

  return <SistemaContext.Provider value={value}>{children}</SistemaContext.Provider>
}

export function useSistema() {
  const ctx = useContext(SistemaContext)
  if (!ctx) {
    return {
      logs: [],
      solicitacoes: [],
      ultimaRotacao: null,
      loading: false,
      recarregar: () => {},
      logAction: () => {},
      addSolicitacao: () => {},
      resolveSolicitacao: () => {},
      rotacionarLogs: () => {},
    }
  }
  return ctx
}

function toLogUI(row) {

  let detalhes = row.detalhes
  let ip = null
  if (detalhes && typeof detalhes === 'object') {
    ip = detalhes.ip || null
    if (detalhes.texto != null) detalhes = detalhes.texto
  }

  const joinUser = row.usuario || {}
  return {
    id: row.id,
    timestamp: row.timestamp,
    tipo: row.tipo,
    acao: row.acao,
    recurso: row.recurso,
    recursoId: row.recurso_id,
    detalhes,
    antes: row.antes,
    depois: row.depois,
    usuarioId: row.usuario_id,
    usuarioNome: row.usuario_nome || joinUser.nome || null,
    usuarioEmail: joinUser.email || null,
    ip,
  }
}

function toSolicitacaoUI(row) {
  return {
    id: row.id,
    tipo: row.tipo,
    chassi: row.chassi,
    vendedor: row.vendedor,
    descricao: row.descricao,
    status: row.status,
    criadoEm: row.criado_em,
    resolucao: row.resolucao,
    justificativa: row.justificativa,
    resolvidoEm: row.resolvido_em,
    solicitanteId: row.solicitante_id,
    recursoId: row.recurso_id,
    recursoTipo: row.recurso_tipo,
  }
}
