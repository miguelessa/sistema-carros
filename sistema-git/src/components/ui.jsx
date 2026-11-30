
export const statusColorMap = {
  "Em preparação": "bg-amber-100 text-amber-700 border-amber-200",
  "Em serviço": "bg-blue-100 text-blue-700 border-blue-200",
  'Em rota': "bg-blue-100 text-blue-700 border-blue-200",
  'Pronto': "bg-violet-100 text-violet-700 border-violet-200",
  'Entregue': "bg-emerald-100 text-emerald-700 border-emerald-200",
  'Atrasado': "bg-red-100 text-red-700 border-red-200",
  'Cancelado': "bg-slate-200 text-slate-600 border-slate-300",
  'Pendente': "bg-orange-100 text-orange-700 border-orange-200",
  'Ativo': "bg-emerald-100 text-emerald-700 border-emerald-200",
  'Inativo': "bg-slate-200 text-slate-600 border-slate-300",

  'Prioridade': "bg-black text-white border-black",
  'Interesse': "bg-pink-100 text-pink-800 border-pink-300",
}

export function StatusBadge({ status }) {
  const success = ['Pronto', 'Pronta', 'Entregue', 'Concluído', 'Concluída', 'Ativo'].includes(status)
  const warning = ['Pendente', 'Em preparação', 'Em serviço', 'Em rota', 'Em andamento'].includes(status)
  const danger = ['Atrasado', 'Prioridade'].includes(status)
  const classes = `semantic-status status-${success ? 'success' : warning ? 'warning' : danger ? 'danger' : 'neutral'}`
  return (
    <span className={`badge border ${classes}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {status}
    </span>
  )
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(value)
}

export function formatDate(iso) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function formatDateTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''

  return d.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}
