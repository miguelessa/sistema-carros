


import { useState, useMemo } from 'react'

const PALETTE = {
  'Entregue': '#526777',
  'Em rota': '#8495a3',
  "Em serviço": '#8495a3',
  "Em preparação": '#919397',
  'Pronto': '#a6afb7',
  'Atrasado': '#5f6268',
  'Cancelado': '#94a3b8',
  'Pendente': '#b2b6ba',
}


export function DonutChart({ data, size = 220 }) {
  const [hover, setHover] = useState(null)
  const total = useMemo(() => data.reduce((s, d) => s + d.value, 0), [data])
  if (total === 0) return <EmptyState message="Sem dados" />
  const radius = 45
  const strokeWidth = 20
  const cx = 50
  const cy = 50
  const circumference = 2 * Math.PI * radius
  let acc = 0
  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
      <svg viewBox="0 0 100 100" width={size} height={size} className="flex-shrink-0">
        <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
        {data.map((d, i) => {
          const frac = d.value / total
          const offset = acc * circumference
          acc += frac
          const color = PALETTE[d.name] || '#94a3b8'
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={hover === d.name ? strokeWidth + 4 : strokeWidth}
              strokeDasharray={`${frac * circumference} ${circumference}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${cx} ${cy})`}
              style={{ transition: "stroke-width 200ms ease", cursor: 'pointer' }}
              onMouseEnter={() => setHover(d.name)}
              onMouseLeave={() => setHover(null)}
            >
              <title>{d.name}: {d.value}</title>
            </circle>
          )
        })}
        <text x="50" y="48" textAnchor="middle" className="fill-slate-800" style={{ fontSize: '8px', fontWeight: 700 }}>{total}</text>
        <text x="50" y="58" textAnchor="middle" className="fill-slate-500" style={{ fontSize: '4px' }}>total</text>
      </svg>
      <div className="flex flex-col gap-1.5 text-sm">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-2 min-w-[140px]"
            onMouseEnter={() => setHover(d.name)} onMouseLeave={() => setHover(null)}>
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: PALETTE[d.name] || '#94a3b8' }} />
            <span className={`flex-1 ${hover === d.name ? "text-slate-900 font-medium" : 'text-slate-600'}`}>{d.name}</span>
            <span className="text-slate-500 tabular-nums">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}


export function LineChart({ data, lines = [], height = 250 }) {
  const [hover, setHover] = useState(null)
  if (!data.length) return <EmptyState message="Sem dados" />
  const padding = { top: 20, right: 16, bottom: 28, left: 32 }
  const width = 600
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const allValues = lines.flatMap(l => data.map(d => d[l.key] || 0))
  const maxV = Math.max(...allValues, 1)
  const minV = 0
  const x = (i) => padding.left + (i * innerW) / (data.length - 1 || 1)
  const y = (v) => padding.top + innerH - ((v - minV) / (maxV - minV || 1)) * innerH

  const ticks = Array.from({ length: 4 }, (_, i) => Math.round((maxV * i) / 3))
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} preserveAspectRatio="xMidYMid meet">
      {}
      {ticks.map((t, i) => (
        <line key={i} x1={padding.left} x2={width - padding.right} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeDasharray="3 3" />
      ))}
      {}
      {ticks.map((t, i) => (
        <text key={i} x={padding.left - 6} y={y(t) + 4} textAnchor="end" style={{ fontSize: '10px', fill: '#94a3b8' }}>{t}</text>
      ))}
      {}
      {data.map((d, i) => (
        <text key={i} x={x(i)} y={height - padding.bottom + 14} textAnchor="middle" style={{ fontSize: '10px', fill: '#94a3b8' }}>{d.mes || d.label || ''}</text>
      ))}
      {}
      {lines.map((line, idx) => {
        const pts = data.map((d, i) => `${x(i)},${y(d[line.key] || 0)}`).join(" ")
        const color = line.color || '#607888'
        const isHover = hover === null || hover === idx
        return (
          <g key={idx} opacity={isHover ? 1 : 0.3} style={{ transition: "opacity 200ms" }}
             onMouseEnter={() => setHover(idx)} onMouseLeave={() => setHover(null)}>
            <polyline
              fill="none"
              stroke={color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={pts}
            />
            {data.map((d, i) => (
              <circle key={i} cx={x(i)} cy={y(d[line.key] || 0)} r="3" fill="white" stroke={color} strokeWidth="2" />
            ))}
          </g>
        )
      })}
      {}
      <g transform={`translate(${padding.left}, ${padding.top - 10})`}>
        {lines.map((line, idx) => (
          <g key={idx} transform={`translate(${idx * 110}, 0)`}>
            <circle cx="0" cy="0" r="3" fill={line.color} />
            <text x="8" y="3" style={{ fontSize: '10px', fill: '#475569' }}>{line.label}</text>
          </g>
        ))}
      </g>
    </svg>
  )
}


export function BarChart({ data, color = '#607888', height = 250 }) {
  if (!data.length) return <EmptyState message="Sem dados" />
  const padding = { top: 20, right: 16, bottom: 40, left: 32 }
  const width = 600
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const maxV = Math.max(...data.map(d => d.value), 1)
  const barW = (innerW / data.length) * 0.6
  const gap = (innerW / data.length) * 0.4
  const ticks = Array.from({ length: 4 }, (_, i) => Math.round((maxV * i) / 3))
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height={height} preserveAspectRatio="xMidYMid meet">
      {ticks.map((t, i) => (
        <line key={i} x1={padding.left} x2={width - padding.right} y1={padding.top + innerH - (t / maxV) * innerH} y2={padding.top + innerH - (t / maxV) * innerH} stroke="#e2e8f0" strokeDasharray="3 3" />
      ))}
      {ticks.map((t, i) => (
        <text key={i} x={padding.left - 6} y={padding.top + innerH - (t / maxV) * innerH + 4} textAnchor="end" style={{ fontSize: '10px', fill: '#94a3b8' }}>{t}</text>
      ))}
      {data.map((d, i) => {
        const h = (d.value / maxV) * innerH
        const bx = padding.left + i * (barW + gap) + gap / 2
        const by = padding.top + innerH - h
        const gradientId = `bar-grad-${i}`
        return (
          <g key={i}>
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.95" />
                <stop offset="100%" stopColor={color} stopOpacity="0.7" />
              </linearGradient>
            </defs>
            <rect x={bx} y={by} width={barW} height={h} fill={`url(#${gradientId})`} rx="4" ry="4" style={{ transition: "fill 200ms" }}>
              <title>{d.label}: {d.value}</title>
            </rect>
            <text x={bx + barW / 2} y={height - padding.bottom + 14} textAnchor="middle" style={{ fontSize: '10px', fill: '#94a3b8' }}>{d.label}</text>
            <text x={bx + barW / 2} y={by - 4} textAnchor="middle" style={{ fontSize: '10px', fill: '#475569', fontWeight: 600 }}>{d.value}</text>
          </g>
        )
      })}
    </svg>
  )
}

function EmptyState({ message }) {
  return (
    <div className="h-full flex items-center justify-center text-sm text-slate-400 py-12">
      {message}
    </div>
  )
}
