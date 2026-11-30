import { useEffect, useRef, useState, useCallback } from 'react'
import { Eraser, Check, PenLine } from 'lucide-react'

const TINTA = '#0f172a'                                                               








export default function SignaturePad({ value, onChange }) {
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const desenhandoRef = useRef(false)
  const ultimoPontoRef = useRef(null)
  const vazioRef = useRef(true)
  const [vazio, setVazio] = useState(true)
  const [confirmado, setConfirmado] = useState(false)

  const pintarFundoBranco = useCallback((ctx, canvas) => {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.restore()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width * ratio
    canvas.height = rect.height * ratio
    const ctx = canvas.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.scale(ratio, ratio)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = TINTA
    ctx.lineWidth = 2.2
    ctxRef.current = ctx

    if (value) {
      const img = new Image()
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height)
        vazioRef.current = false
        setVazio(false)
      }
      img.src = value
    }
  }, [])                                                   

  const pegarPonto = useCallback((e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }, [])

  const iniciar = useCallback((e) => {
    if (confirmado) return
    e.preventDefault()
    canvasRef.current.setPointerCapture?.(e.pointerId)
    desenhandoRef.current = true
    ultimoPontoRef.current = pegarPonto(e)
    setConfirmado(false)
  }, [pegarPonto, confirmado])

  const mover = useCallback((e) => {
    if (!desenhandoRef.current || confirmado) return
    e.preventDefault()
    const ctx = ctxRef.current
    ctx.strokeStyle = TINTA
    const ponto = pegarPonto(e)
    const ultimo = ultimoPontoRef.current
    ctx.beginPath()
    ctx.moveTo(ultimo.x, ultimo.y)
    ctx.lineTo(ponto.x, ponto.y)
    ctx.stroke()
    ultimoPontoRef.current = ponto
    if (vazioRef.current) {
      vazioRef.current = false
      setVazio(false)
    }
  }, [pegarPonto, confirmado])

  const terminar = useCallback(() => {
    desenhandoRef.current = false
    ultimoPontoRef.current = null
  }, [])

  const limpar = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = ctxRef.current
    pintarFundoBranco(ctx, canvas)
    ctx.strokeStyle = TINTA
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    vazioRef.current = true
    setVazio(true)
    setConfirmado(false)
    onChange?.(null)
  }, [onChange, pintarFundoBranco])

  const confirmar = useCallback(() => {
    if (vazioRef.current) return
    const canvas = canvasRef.current

    const exportCanvas = document.createElement('canvas')
    exportCanvas.width = canvas.width
    exportCanvas.height = canvas.height
    const exportCtx = exportCanvas.getContext('2d')
    exportCtx.fillStyle = '#ffffff'
    exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height)
    exportCtx.drawImage(canvas, 0, 0)
    const dataUrl = exportCanvas.toDataURL('image/png')
    setConfirmado(true)
    onChange?.(dataUrl)
  }, [onChange])

  return (
    <div className="space-y-2">
      <div
        className={`relative rounded-xl border-2 border-dashed transition-colors signature-surface ${
          confirmado
            ? 'border-emerald-300'
            : 'border-byd-300'
        }`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={iniciar}
          onPointerMove={mover}
          onPointerUp={terminar}
          onPointerCancel={terminar}
          onPointerLeave={terminar}
          className="block w-full h-[140px] sm:h-[180px] rounded-xl touch-none cursor-crosshair bg-white"
          style={{ touchAction: 'none', backgroundColor: '#ffffff' }}
          aria-label="Área de assinatura do cliente"
          role="img"
        />
        {vazio && !confirmado && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="flex items-center gap-2 text-slate-400 text-sm">
              <PenLine size={16} />
              <span>Cliente assine aqui</span>
            </div>
          </div>
        )}
        {confirmado && (
          <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-medium">
            <Check size={12} /> Capturada
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-500">
          {confirmado ? "Assinatura pronta" : vazio ? "Aguardando assinatura" : "Toque em \"Usar\" para confirmar"}
        </span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={limpar}
            disabled={vazio}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Eraser size={13} /> Limpar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={vazio || confirmado}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-byd-500 text-white hover:bg-byd-600 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check size={13} /> Usar
          </button>
        </div>
      </div>
    </div>
  )
}
