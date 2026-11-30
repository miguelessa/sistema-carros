import { Smile, Meh, Frown, MessageSquare } from 'lucide-react'

const CATEGORIAS = [
  { id: 'vendedor', label: 'Vendedor' },
  { id: 'entregador', label: 'Entregador' },
  { id: 'loja', label: 'Loja' },
]






const NIVEIS = [
  { id: 'satisfeito', valor: 5, label: 'Satisfeito', icon: Smile, color: 'emerald' },
  { id: 'neutro', valor: 3, label: 'Neutro', icon: Meh, color: 'slate' },
  { id: 'insatisfeito', valor: 1, label: 'Insatisfeito', icon: Frown, color: 'red' },
]

const COLOR_CLASSES = {
  emerald: {
    on: "bg-emerald-500 text-white border-emerald-500",
    off: "bg-white text-slate-700 border-slate-200 hover:bg-emerald-50",
  },
  slate: {
    on: "bg-slate-500 text-white border-slate-500",
    off: "bg-white text-slate-700 border-slate-200 hover:bg-slate-100",
  },
  red: {
    on: "bg-red-500 text-white border-red-500",
    off: "bg-white text-slate-700 border-slate-200 hover:bg-red-50",
  },
}

const NIVEL_BY_ID = Object.fromEntries(NIVEIS.map(n => [n.id, n]))


export default function SatisfacaoModal({ value = {}, onChange }) {
  const setNivel = (cat, nivelId) => {
    const found = NIVEL_BY_ID[nivelId]
    if (!found) return
    const next = {
      ...value,
      [cat]: { ...(value[cat] || {}), nivel: found.id, valor: found.valor },
    }
    onChange?.(next)
  }

  const setObs = (cat, observacao) => {
    const next = {
      ...value,
      [cat]: { ...(value[cat] || {}), observacao },
    }
    onChange?.(next)
  }

  const completo = CATEGORIAS.every(c => value[c.id]?.valor)

  return (
    <div className="space-y-4">
      {CATEGORIAS.map(cat => (
        <section key={cat.id} className="card p-4">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Como você avalia o {cat.label}?</h3>
          <div className="grid grid-cols-3 gap-2">
            {NIVEIS.map(n => {
              const Icon = n.icon
              const isActive = value[cat.id]?.nivel === n.id
              const classes = COLOR_CLASSES[n.color]
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setNivel(cat.id, n.id)}
                  className={`flex flex-col items-center gap-1 p-3 rounded-lg border text-xs font-medium transition-colors ${isActive ? classes.on : classes.off}`}
                >
                  <Icon size={20} />
                  {n.label}
                </button>
              )
            })}
          </div>
          {value[cat.id]?.nivel && (
            <div className="mt-3">
              <label className="text-xs text-slate-500 flex items-center gap-1 mb-1">
                <MessageSquare size={12} />
                Observação (opcional)
              </label>
              <textarea
                rows={2}
                placeholder="Deixe um comentário..."
                value={value[cat.id]?.observacao || ''}
                onChange={e => setObs(cat.id, e.target.value)}
                className="input text-xs resize-none"
              />
            </div>
          )}
        </section>
      ))}
      {completo && (
        <p className="text-xs text-emerald-700">Avaliação completa.</p>
      )}
    </div>
  )
}
