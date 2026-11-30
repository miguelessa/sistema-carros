import { useEffect, useRef, useState, memo, useCallback } from 'react'
import { Camera, X, Image as ImageIcon, AlertTriangle, ZoomIn } from 'lucide-react'


function PhotoUploadImpl({
  value = [],
  onChange,
  maxFiles = 5,
  maxSizeMB = 5,
  accept = 'image/jpeg,image/png,image/webp',
  disabled = false,
}) {
  const [previews, setPreviews] = useState([])
  const [error, setError] = useState(null)
  const [zoomIdx, setZoomIdx] = useState(null)
  const inputRef = useRef(null)

  useEffect(() => {
    const next = value.map(file => ({
      key: `${file.name}_${file.lastModified}_${file.size}`,
      url: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    }))
    setPreviews(next)
    return () => next.forEach(p => URL.revokeObjectURL(p.url))
  }, [value])

  const handleAdd = useCallback((e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''                                         
    if (!files.length) return
    const current = [...value]
    setError(null)
    for (const file of files) {
      if (current.length >= maxFiles) {
        setError(`Limite de ${maxFiles} fotos atingido.`)
        break
      }
      const sizeMB = file.size / (1024 * 1024)
      if (sizeMB > maxSizeMB) {
        setError(`"${file.name}" excede ${maxSizeMB} MB.`)
        continue
      }
      const allowedTypes = accept.split(',').map(a => a.trim().toLowerCase())
      if (!allowedTypes.includes(file.type.toLowerCase())) {
        setError(`"${file.name}" não é uma imagem válida.`)
        continue
      }
      current.push(file)
    }
    onChange?.(current)
  }, [value, maxFiles, maxSizeMB, accept, onChange])

  const handleRemove = useCallback((idx) => {
    const next = value.filter((_, i) => i !== idx)
    onChange?.(next)
    setError(null)
    setZoomIdx((z) => {
      if (z === null) return null
      if (z === idx) return null
      if (z > idx) return z - 1
      return z
    })
  }, [value, onChange])

  useEffect(() => {
    if (zoomIdx === null) return
    const onKey = (e) => {
      if (e.key === 'Escape') setZoomIdx(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomIdx])

  const totalMB = (value.reduce((s, f) => s + f.size, 0) / (1024 * 1024)).toFixed(1)

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        capture="environment"
        onChange={handleAdd}
        className="hidden"
        disabled={disabled}
      />

      {previews.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {previews.map((p, idx) => (
            <div
              key={p.key}
              className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-square cursor-zoom-in"
              onClick={() => setZoomIdx(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === " ") {
                  e.preventDefault()
                  setZoomIdx(idx)
                }
              }}
              aria-label={`Ampliar preview de ${p.name}`}
            >
              <img src={p.url} alt={p.name} loading="lazy" className="w-full h-full object-cover transition-transform group-hover:scale-105" />
              <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 transition-colors flex items-center justify-center pointer-events-none">
                <ZoomIn size={20} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleRemove(idx) }}
                disabled={disabled}
                className="absolute top-1 right-1 p-1 rounded-full bg-slate-900/70 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                aria-label="Remover foto"
              >
                <X size={14} />
              </button>
              <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-900/80 to-transparent text-white text-[10px] px-2 py-1 truncate">
                {p.name}
              </div>
            </div>
          ))}
        </div>
      )}

      {}
      {zoomIdx !== null && previews[zoomIdx] && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomIdx(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Preview da foto"
        >
          <div
            className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previews[zoomIdx].url}
              alt={previews[zoomIdx].name}
              className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl bg-slate-100"
            />
            <div className="mt-3 flex items-center gap-3 text-white text-xs">
              <span className="font-medium truncate max-w-[40ch]">{previews[zoomIdx].name}</span>
              <span className="text-slate-300">
                {(previews[zoomIdx].size / (1024 * 1024)).toFixed(2)} MB
              </span>
            </div>
            <button
              type="button"
              onClick={() => setZoomIdx(null)}
              className="absolute -top-2 -right-2 p-2 rounded-full bg-slate-900/80 text-white hover:bg-red-600 transition-colors shadow-lg"
              aria-label="Fechar preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-slate-500 flex items-center gap-1">
          <ImageIcon size={12} />
          {value.length}/{maxFiles} fotos  {totalMB} MB
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || value.length >= maxFiles}
          className="btn-secondary text-xs"
        >
          <Camera size={14} />
          {value.length === 0 ? "Adicionar foto" : "Adicionar mais"}
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-600 flex items-center gap-1.5">
          <AlertTriangle size={12} />
          {error}
        </p>
      )}

      {value.length === 0 && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Adicione ao menos 1 foto da entrega para concluir.
        </p>
      )}
    </div>
  )
}

export default memo(PhotoUploadImpl)
