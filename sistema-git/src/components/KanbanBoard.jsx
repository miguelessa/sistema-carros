import { memo, useMemo, useState } from 'react'

const KanbanColumn = memo(function KanbanColumn({ column, items, renderCard }) {
  const [limit, setLimit] = useState(20)
  return <section className="kanban-column" aria-label={`${column.label}: ${items.length}`}>
    <header className="kanban-heading">
      <div><h3 className="font-semibold text-slate-800">{column.label}</h3><p className="text-xs text-slate-500 mt-1">{column.hint}</p></div>
      <span className={`badge border semantic-status status-${column.tone || 'neutral'}`}>{items.length}</span>
    </header>
    <div className="kanban-cards">
      {items.length === 0 && <p className="kanban-empty">Nenhum cartão nesta etapa.</p>}
      {items.slice(0, limit).map(item => <div className="kanban-item" key={item.id}>{renderCard(item)}</div>)}
      {items.length > limit && <button className="btn-secondary w-full" onClick={() => setLimit(n => n + 20)}>Mostrar mais {Math.min(20, items.length - limit)} cartões</button>}
    </div>
  </section>
})

export default function KanbanBoard({ items, columns, getColumn, renderCard, label = 'Quadro de trabalho' }) {
  const groups = useMemo(() => {
    const result = new Map(columns.map(c => [c.id, []]))
    for (const item of items) result.get(getColumn(item))?.push(item)
    return result
  }, [items, columns, getColumn])
  return <div className="kanban-board" role="region" aria-label={label}>
    {columns.map(column => <KanbanColumn key={column.id} column={column} items={groups.get(column.id)} renderCard={renderCard} />)}
  </div>
}
