import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Camera, FileText, Download, ZoomIn, X, ListChecks, Smile, Loader2, PenLine, Hash, Calendar, Truck, User as UserIcon } from 'lucide-react'
import { StatusBadge, formatDateTime } from '../components/ui'
import { useToast } from '../context/ToastContext'
import * as entregasService from '../services/entregas'
import { downloadFile } from '../services/storage'



const SATISFACAO_LABELS = {
  vendedor: 'Vendedor',
  entregador: 'Entregador',
  loja: 'Loja',
}

const TOPICO_LABELS = {
  pdi: 'P.D.I.',
  equipamentos: 'Equipamentos',
  documentacao: "Documentação",
  acessorios: "Acessórios",
}

function dataUrlToBlob(dataUrl) {
  const [meta, b64] = String(dataUrl).split(',')
  const mimeMatch = /data:([^;]+);base64/.exec(meta)
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream'
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

function triggerDownload(url, filename) {
  const a = document.createElement('a')
  a.href = url
  if (filename) a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

function safeFilename(s, fallback = 'arquivo') {
  return String(s || fallback).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80) || fallback
}

export default function EntregaDetalhes({ entregaId, onBack }) {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [detalhes, setDetalhes] = useState(null)
  const [zoomFoto, setZoomFoto] = useState(null)
  const [zoomAssinatura, setZoomAssinatura] = useState(false)
  const [fotosFalhas, setFotosFalhas] = useState({})
  const [photoUrls, setPhotoUrls] = useState({})

  const carregar = useCallback(async () => {
    if (!entregaId) return
    setLoading(true)
    setFotosFalhas({})
    const { data, error } = await entregasService.obterDetalhes(entregaId)
    if (error) {
      toast.error(`Falha ao carregar detalhes: ${error.message || "verifique a conexão"}`)
      setDetalhes(null)
    } else {
      setDetalhes(data)
    }
    setLoading(false)
  }, [entregaId, toast])

  useEffect(() => { carregar() }, [carregar])

  const entrega = detalhes?.entrega
  const fotos = detalhes?.fotos || []
  useEffect(() => {
    let cancelled = false
    const urls = []
    setPhotoUrls({})
    setFotosFalhas({})
    setZoomFoto(null)
                                                                                        
    for (const foto of detalhes?.fotos || []) {
      const path = foto.storagePath || foto.storage_path
      void (async () => {
        try {
          if (!path) throw new Error('Foto sem referência de arquivo.')
          const { data: blob, error } = await downloadFile('entregas-fotos', path)
          if (error) throw error
          if (!blob?.type?.startsWith('image/')) throw new Error('Formato de imagem inválido.')
          if (cancelled) return
          const url = URL.createObjectURL(blob)
          urls.push(url)
          setPhotoUrls(prev => ({ ...prev, [foto.id]: url }))
        } catch {
          if (!cancelled) setFotosFalhas(prev => ({ ...prev, [foto.id]: true }))
        }
      })()
    }
    return () => {
      cancelled = true
      urls.forEach(url => URL.revokeObjectURL(url))
    }
  }, [detalhes?.fotos])
  const checklist = detalhes?.checklist || []
  const satisfacao = detalhes?.satisfacao || []

  const assinatura = entrega?.veiculo?.assinatura || null
  const nomeAssinante = entrega?.veiculo?.nomeAssinante || entrega?.veiculo?.nome_assinante || null
  const assinadoEm = entrega?.veiculo?.assinadoEm || entrega?.veiculo?.assinado_em || null

  const checklistPorTopico = useMemo(() => {
    const map = {}
    checklist.forEach(item => {
      const t = item.topico || 'outros'
      if (!map[t]) map[t] = []
      map[t].push(item)
    })
    return map
  }, [checklist])

  const downloadAssinaturaPng = useCallback(() => {
    if (!assinatura) return
    try {
      const blob = dataUrlToBlob(assinatura)
      const url = URL.createObjectURL(blob)
      const filename = `assinatura_${safeFilename(nomeAssinante, 'cliente')}_${safeFilename(entrega?.id || 'entrega', 'entrega')}.png`
      triggerDownload(url, filename)
      setTimeout(() => URL.revokeObjectURL(url), 5_000)
    } catch (e) {
      toast.error("Não foi possível baixar a assinatura.")
    }
  }, [assinatura, nomeAssinante, entrega?.id, toast])

  const downloadAssinaturaPdf = useCallback(() => {
    if (!assinatura) return
    try {





      const win = window.open('', '_blank', 'noopener,noreferrer')
      if (!win) {
        toast.error("Permita pop-ups para exportar a assinatura como PDF.")
        return
      }
      const html = `<!doctype html><html><head><title>Assinatura</title>
        <style>
          body { margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; }
          h1 { font-size: 16px; margin: 0 0 8px; }
          .meta { font-size: 11px; color: #64748b; margin-bottom: 16px; }
          .frame { border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; background: #fff; display: inline-block; }
          img { display: block; max-width: 600px; max-height: 240px; }
        </style></head><body>
        <h1>Assinatura de recebimento</h1>
        <div class="meta">
          <div><strong>Entrega:</strong> ${safeFilename(entrega?.id || '')}</div>
          <div><strong>Assinante:</strong> ${safeFilename(nomeAssinante, "Não informado")}</div>
          <div><strong>Data:</strong> ${assinadoEm ? formatDateTime(assinadoEm) : ''}</div>
        </div>
        <div class="frame"><img src="${assinatura}" alt="Assinatura"/></div>
        <script>window.onload = () => { setTimeout(() => window.print(), 200); };</script>
        </body></html>`
      win.document.write(html)
      win.document.close()
    } catch (e) {
      toast.error("Falha ao gerar PDF da assinatura.")
    }
  }, [assinatura, nomeAssinante, assinadoEm, entrega?.id, toast])

  const downloadFoto = useCallback(async (foto) => {
    const url = foto?.urlPublica
    if (!url && !foto?.storagePath && !foto?.storage_path) {
      toast.error("Esta foto não possui URL disponível.")
      return
    }

    const path = foto.storagePath || foto.storage_path || ''
    const originalName = path.split('/').pop() || `foto-${foto.id}`
    const baseName = originalName.replace(/\.[^.]+$/, '')
    let ext = (originalName.match(/\.([a-zA-Z0-9]+)$/)?.[1] || '').toLowerCase()
    if (!ext) {
      const ct = foto.contentType || foto.content_type || ''
      if (/jpeg/i.test(ct)) ext = 'jpg'
      else if (/png/i.test(ct)) ext = 'png'
      else if (/webp/i.test(ct)) ext = 'webp'
      else ext = 'jpg'
    }
    const filename = `${safeFilename(baseName, `foto-${foto.id}`)}.${ext}`

    try {




      const { data: blob, error } = await downloadFile('entregas-fotos', path)
      if (error) throw error
      if (!blob || !blob.type.startsWith('image/')) throw new Error('O arquivo não é uma imagem válida.')
      const dlUrl = URL.createObjectURL(blob)
      triggerDownload(dlUrl, filename)
      setTimeout(() => URL.revokeObjectURL(dlUrl), 5_000)
    } catch (error) {
      toast.error(`Não foi possível baixar a foto: ${error.message || 'verifique o acesso ao Storage.'}`)
    }
  }, [toast])

  const downloadTodasFotos = useCallback(async () => {
    if (fotos.length === 0) return
    for (let i = 0; i < fotos.length; i++) {

      await downloadFoto(fotos[i])


      await new Promise(r => setTimeout(r, 250))
    }
  }, [fotos, downloadFoto])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando detalhes</p>
        </div>
      </div>
    )
  }

  if (!entrega) {
    return (
      <div className="card p-8 text-center">
        <p className="text-slate-600 mb-4">Entrega não encontrada ou sem permissão.</p>
        {onBack && (
          <button onClick={onBack} className="btn-secondary"><ArrowLeft size={14} /> Voltar</button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex items-center gap-3">
        {onBack && (
          <button onClick={onBack} className="btn-secondary text-xs">
            <ArrowLeft size={14} /> Voltar
          </button>
        )}
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-slate-800">Detalhes da entrega</h2>
          <p className="text-sm text-slate-500 mt-1">Somente leitura, sem possibilidade de alteração.</p>
        </div>
      </div>

      {}
      <div className="card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div className="flex items-center gap-2">
              <Truck size={14} className="text-slate-400" />
              <span className="text-slate-500">Veículo:</span>
              <strong className="text-slate-800">{entrega.veiculo?.modelo || ''}</strong>
              {entrega.veiculo?.placa && <span className="font-mono text-xs text-slate-500">({entrega.veiculo.placa})</span>}
            </div>
            <div className="flex items-center gap-2">
              <UserIcon size={14} className="text-slate-400" />
              <span className="text-slate-500">Cliente:</span>
              <strong className="text-slate-800">{entrega.cliente?.nome || ''}</strong>
            </div>
            <div className="flex items-center gap-2">
              <UserIcon size={14} className="text-slate-400" />
              <span className="text-slate-500">Motorista:</span>
              <strong className="text-slate-800">{entrega.motoristaUser?.nome || entrega.motorista || ''}</strong>
            </div>
            <div className="flex items-center gap-2">
              <Calendar size={14} className="text-slate-400" />
              <span className="text-slate-500">Concluída em:</span>
              <strong className="text-slate-800">{formatDateTime(entrega.concluidaEm || entrega.saida)}</strong>
            </div>
            <div className="flex items-center gap-2">
              <Hash size={14} className="text-slate-400" />
              <span className="text-slate-500">Rota:</span>
              <span className="text-slate-700 truncate max-w-[40ch]">{entrega.origem}  {entrega.destino}</span>
            </div>
          </div>
          <StatusBadge status={entrega.status} />
        </div>
      </div>

      {}
      {entrega.observacoes && (
        <section className="card p-4">
          <h3 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
            <FileText size={14} /> Observações da entrega
          </h3>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{entrega.observacoes}</p>
        </section>
      )}

      {}
      <section className="card p-4">
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            <PenLine size={14} /> Assinatura do cliente
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            {assinatura && (
              <>
                <button onClick={() => setZoomAssinatura(true)} className="btn-secondary text-xs">
                  <ZoomIn size={14} /> Ampliar
                </button>
                <button onClick={downloadAssinaturaPng} className="btn-secondary text-xs">
                  <Download size={14} /> Baixar PNG
                </button>
                <button onClick={downloadAssinaturaPdf} className="btn-primary text-xs">
                  <Download size={14} /> Salvar como PDF
                </button>
              </>
            )}
          </div>
        </div>
        {assinatura ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-col gap-2">
            <img
              src={assinatura}
              alt={`Assinatura de ${nomeAssinante || 'cliente'}`}
              className="max-h-48 w-auto mx-auto bg-white rounded cursor-zoom-in"
              onClick={() => setZoomAssinatura(true)}
            />
            <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1 justify-center">
              <span><strong className="text-slate-700">Assinante:</strong> {nomeAssinante || ''}</span>
              <span><strong className="text-slate-700">Assinado em:</strong> {formatDateTime(assinadoEm)}</span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Esta entrega não possui assinatura registrada.
          </p>
        )}
      </section>

      {}
      <section className="card p-4">
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            <Camera size={14} /> Fotos da entrega
            <span className="text-xs font-normal text-slate-500">({fotos.length})</span>
          </h3>
          {fotos.length > 0 && (
            <button onClick={downloadTodasFotos} className="btn-secondary text-xs">
              <Download size={14} /> Baixar todas
            </button>
          )}
        </div>
        {detalhes?.fotosError && (
          <p role="alert" className="text-sm text-red-700 mb-3">
            {detalhes.fotosError} <button className="underline" onClick={carregar}>Tentar novamente</button>
          </p>
        )}
        {fotos.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Nenhuma foto foi anexada a esta entrega.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {fotos.map((f, idx) => (
              <div key={f.id || idx} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 aspect-square">
                {photoUrls[f.id] && !fotosFalhas[f.id] ? <img
                  src={photoUrls[f.id]}
                  alt={`Foto ${idx + 1}`}
                  loading="lazy"
                  className="w-full h-full object-cover cursor-zoom-in"
                  onClick={() => setZoomFoto({ ...f, urlPublica: photoUrls[f.id] })}
                  onError={() => setFotosFalhas(prev => ({ ...prev, [f.id]: true }))}
                /> : <div className="p-4 text-sm text-slate-500" role="status">{fotosFalhas[f.id] ? 'Foto indisponível. O arquivo pode estar ausente ou sem permissão de acesso.' : 'Carregando foto…'}</div>}
                <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 transition-colors flex items-center justify-center pointer-events-none">
                  <ZoomIn size={20} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); downloadFoto(f) }}
                  className="absolute top-1 right-1 p-1.5 rounded-full bg-slate-900/70 text-white hover:bg-byd-600 transition-colors"
                  aria-label="Baixar foto"
                  title="Baixar foto"
                >
                  <Download size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <ListChecks size={14} /> Checklist
          <span className="text-xs font-normal text-slate-500">({checklist.length} itens)</span>
        </h3>
        {checklist.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Nenhum item de checklist registrado.
          </p>
        ) : (
          <div className="space-y-4">
            {Object.entries(checklistPorTopico).map(([topico, itens]) => (
              <div key={topico}>
                <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">
                  {TOPICO_LABELS[topico] || topico}
                </h4>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {itens.map((it) => (
                    <li key={it.id} className="flex items-start justify-between gap-3 px-3 py-2 bg-white">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-slate-800">{it.item}</p>
                        {it.observacao && <p className="text-xs text-slate-500 mt-0.5">{it.observacao}</p>}
                      </div>
                      <span className={`badge border flex-shrink-0 ${
                        it.resposta === true
                          ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                          : it.resposta === false
                            ? "bg-red-100 text-red-700 border-red-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}>
                        {it.resposta === true ? 'Conforme' : it.resposta === false ? "Não conforme" : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
          <Smile size={14} /> Pesquisa de satisfação
        </h3>
        {satisfacao.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Nenhuma resposta de satisfação registrada.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {Array.from(new Map(satisfacao.map((s) => [s.categoria, s])).values()).map((s) => (
              <li key={s.categoria} className="flex items-start justify-between gap-3 px-3 py-2 bg-white">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800">{SATISFACAO_LABELS[s.categoria] || s.categoria}</p>
                  {s.observacao && <p className="text-xs text-slate-500 mt-0.5">{s.observacao}</p>}
                </div>
                <span className="text-sm font-medium text-slate-700">{s.nivel}/5</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {}
      {zoomAssinatura && assinatura && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomAssinatura(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-w-3xl w-full flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <img src={assinatura} alt="Assinatura ampliada" className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl bg-white p-4" />
            <p className="mt-3 text-white text-xs">{nomeAssinante || ''}  {formatDateTime(assinadoEm)}</p>
            <button onClick={() => setZoomAssinatura(false)} className="absolute -top-2 -right-2 p-2 rounded-full bg-slate-900/80 text-white hover:bg-red-600">
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {}
      {zoomFoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomFoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-w-4xl w-full flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
            <img src={zoomFoto.urlPublica} alt="Foto ampliada" className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl bg-slate-100" />
            <button onClick={() => downloadFoto(zoomFoto)} className="mt-3 btn-primary text-xs">
              <Download size={14} /> Baixar esta foto
            </button>
            <button onClick={() => setZoomFoto(null)} className="absolute -top-2 -right-2 p-2 rounded-full bg-slate-900/80 text-white hover:bg-red-600">
              <X size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
