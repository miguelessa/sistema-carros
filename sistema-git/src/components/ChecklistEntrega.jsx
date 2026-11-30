import { useMemo, useState } from 'react'
import { CheckCircle2, X, Plus, Trash2 } from 'lucide-react'
import { checklistTopicos } from '../data/constants'


export default function ChecklistEntrega({ cliente, veiculo, value, onChange, disabled = false }) {
  const [state, setState] = useState(() => value || { pdi: {}, equipamentos: {}, documentacao: {}, acessorios: { solicitou: null, itens: [] } })

  const hoje = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(new Date())
    } catch {
      return new Date().toLocaleDateString('pt-BR')
    }
  }, [])

  const setResposta = (topico, item, resposta) => {
    setState(prev => {
      const next = { ...prev, [topico]: { ...(prev[topico] || {}), [item]: { resposta, observacao: (prev[topico]?.[item]?.observacao) || '' } } }
      onChange?.(next)
      return next
    })
  }

  const setObservacao = (topico, item, observacao) => {
    setState(prev => {
      const next = { ...prev, [topico]: { ...(prev[topico] || {}), [item]: { resposta: prev[topico]?.[item]?.resposta ?? null, observacao } } }
      onChange?.(next)
      return next
    })
  }

  const setAcessorioSolicitou = (solicitou) => {
    setState(prev => {
      const next = { ...prev, acessorios: { ...prev.acessorios, solicitou } }
      onChange?.(next)
      return next
    })
  }

  const addAcessorio = () => {
    setState(prev => {
      const itens = [...(prev.acessorios?.itens || [])]
      if (itens.length >= 5) return prev
      itens.push({ id: Date.now().toString(), nome: '', instalado: null })
      const next = { ...prev, acessorios: { ...prev.acessorios, itens } }
      onChange?.(next)
      return next
    })
  }

  const updateAcessorio = (id, patch) => {
    setState(prev => {
      const itens = (prev.acessorios?.itens || []).map(i => i.id === id ? { ...i, ...patch } : i)
      const next = { ...prev, acessorios: { ...prev.acessorios, itens } }
      onChange?.(next)
      return next
    })
  }

  const removeAcessorio = (id) => {
    setState(prev => {
      const itens = (prev.acessorios?.itens || []).filter(i => i.id !== id)
      const next = { ...prev, acessorios: { ...prev.acessorios, itens } }
      onChange?.(next)
      return next
    })
  }

  const obrigatoriosCompletos = useMemo(() => {
    return ['pdi', 'equipamentos', 'documentacao'].every(topico => {
      const t = checklistTopicos.find(x => x.id === topico)
      return t.itens.every(item => {
        const r = state[topico]?.[item]?.resposta
        return r === true || r === false
      })
    })
  }, [state])

  return (
    <div className="space-y-4">
      <header className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs grid grid-cols-2 gap-2">
        <div><span className="text-slate-500">Cliente:</span> <strong>{cliente?.nome || ''}</strong></div>
        <div><span className="text-slate-500">Data:</span> <strong>{hoje}</strong></div>
        <div><span className="text-slate-500">Veículo:</span> <strong>{veiculo?.modelo || ''}</strong></div>
        <div><span className="text-slate-500">Chassi:</span> <strong className="font-mono">{veiculo?.chassi || ''}</strong></div>
      </header>

      {checklistTopicos.map((topico) => {
        if (!topico.especial) {
          return (
            <section key={topico.id} className="card p-4">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">{topico.label}</h3>
              <ul className="space-y-3">
                {topico.itens.map(item => {
                  const resp = state[topico.id]?.[item]?.resposta
                  const obs = state[topico.id]?.[item]?.observacao || ''
                  return (
                    <li key={item} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm text-slate-700 flex-1">{item}</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => setResposta(topico.id, item, true)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-50 ${resp === true ? "bg-emerald-500 text-white border-emerald-500" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}
                          >
                            Sim
                          </button>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => setResposta(topico.id, item, false)}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-50 ${resp === false ? "bg-red-500 text-white border-red-500" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}
                          >
                            Não
                          </button>
                        </div>
                      </div>
                      {resp === false && (
                        <input
                          type="text"
                          placeholder="Observação (opcional)"
                          value={obs}
                          disabled={disabled}
                          onChange={e => setObservacao(topico.id, item, e.target.value)}
                          className="input text-xs"
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        }

        return (
          <section key={topico.id} className="card p-4">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">{topico.label}</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-700 flex-1">Cliente solicitou instalação de acessórios?</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setAcessorioSolicitou(true)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-50 ${state.acessorios?.solicitou === true ? "bg-emerald-500 text-white border-emerald-500" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setAcessorioSolicitou(false)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-50 ${state.acessorios?.solicitou === false ? "bg-red-500 text-white border-red-500" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}
                  >
                    Não
                  </button>
                </div>
              </div>

              {state.acessorios?.solicitou === true && (
                <div className="space-y-2 pl-3 border-l-2 border-slate-200">
                  {(state.acessorios?.itens || []).map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 w-4">{idx + 1}.</span>
                      <input
                        type="text"
                        placeholder="Acessório"
                        value={item.nome}
                        disabled={disabled}
                        onChange={e => updateAcessorio(item.id, { nome: e.target.value })}
                        className="input text-xs flex-1"
                      />
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => updateAcessorio(item.id, { instalado: true })}
                          className={`p-1 rounded-md text-xs border ${item.instalado === true ? "bg-emerald-500 text-white border-emerald-500" : "bg-white text-slate-700 border-slate-200"}`}
                          title="Instalado"
                        >
                          <CheckCircle2 size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => updateAcessorio(item.id, { instalado: false })}
                          className={`p-1 rounded-md text-xs border ${item.instalado === false ? "bg-red-500 text-white border-red-500" : "bg-white text-slate-700 border-slate-200"}`}
                          title="Não instalado"
                        >
                          <X size={12} />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => removeAcessorio(item.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Remover"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  {(state.acessorios?.itens?.length || 0) < 5 && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={addAcessorio}
                      className="btn-secondary text-xs"
                    >
                      <Plus size={12} />
                      Adicionar acessório
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )
      })}

      {obrigatoriosCompletos && (
        <p className="text-xs text-emerald-700 flex items-center gap-1.5">
          <CheckCircle2 size={12} />
          Checklist completa.
        </p>
      )}
    </div>
  )
}
