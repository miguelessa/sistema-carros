import { useState, useCallback, memo } from 'react'
import { FileText, Printer, Download, ExternalLink } from 'lucide-react'
import Modal from './Modal'


function DocumentosModalImpl({ open, onClose, cliente, veiculo, documentos = [] }) {
  const [gerando, setGerando] = useState(false)
  const [termoHtml, setTermoHtml] = useState(null)

  const gerarTermo = useCallback(() => {
    setGerando(true)
    const html = buildTermoHtml({ cliente, veiculo })
    setTermoHtml(html)
    window.requestAnimationFrame(() => setGerando(false))
  }, [cliente, veiculo])

  const imprimir = useCallback(() => {
    if (!termoHtml) return
    const w = window.open('', '_blank', 'width=900,height=700')
    if (!w) {

      const iframe = document.createElement('iframe')
      iframe.style.position = 'fixed'
      iframe.style.right = '0'
      iframe.style.bottom = '0'
      iframe.style.width = '0'
      iframe.style.height = '0'
      iframe.srcdoc = termoHtml
      document.body.appendChild(iframe)
      iframe.onload = () => {
        iframe.contentWindow.focus()
        iframe.contentWindow.print()
      }
      return
    }
    w.document.open()
    w.document.write(termoHtml)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 250)
  }, [termoHtml])

  const baixar = useCallback(() => {
    if (!termoHtml) return
    const blob = new Blob([termoHtml], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `termo-aceite-${cliente?.cpfCnpj || cliente?.cpf || 'cliente'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }, [termoHtml, cliente])

  return (
    <Modal open={open} onClose={onClose} title="Documentos para impresso" size="lg">
      <div className="space-y-4">
        <div className="text-xs text-slate-600">
          Documentos disponíveis para <strong>{cliente?.nome || ''}</strong>  {veiculo?.modelo || ''}
        </div>

        <div className="card divide-y divide-slate-200">
          {documentos.length === 0 ? (
            <div className="p-4 text-sm text-slate-500 flex items-center gap-2">
              <FileText size={16} />
              Nenhum documento vinculado. Gere o termo abaixo.
            </div>
          ) : (
            documentos.map(doc => (
              <div key={doc.id} className="p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <FileText size={16} className="text-byd-500" />
                  <div>
                    <div className="font-medium">{doc.nome_arquivo || doc.tipo}</div>
                    <div className="text-xs text-slate-500">{doc.tipo}</div>
                  </div>
                </div>
                {doc.storage_path && (
                  <a
                    href={doc.url_publica || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost text-xs"
                  >
                    <ExternalLink size={12} />
                    Abrir
                  </a>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-700">Termo de Aceite de Veículo</h3>
          <p className="text-xs text-slate-500">
            Documento padrão preenchido com os dados do cliente e veículo. Use
            o botão "Imprimir" para imprimir diretamente, ou "Baixar" para
            salvar o arquivo HTML.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={gerarTermo} disabled={gerando} className="btn-secondary text-xs">
              <FileText size={14} />
              {gerando ? 'Gerando...' : "Gerar termo"}
            </button>
            {termoHtml && (
              <>
                <button onClick={imprimir} className="btn-primary text-xs">
                  <Printer size={14} />
                  Imprimir
                </button>
                <button onClick={baixar} className="btn-secondary text-xs">
                  <Download size={14} />
                  Baixar HTML
                </button>
              </>
            )}
          </div>
          {termoHtml && (
            <iframe
              title="Pré-visualização do termo"
              srcDoc={termoHtml}
              className="w-full h-72 border border-slate-200 rounded-lg bg-white"
            />
          )}
        </div>
      </div>
    </Modal>
  )
}

export default memo(DocumentosModalImpl)

function buildTermoHtml({ cliente, veiculo }) {
  const hoje = new Date().toLocaleDateString('pt-BR')
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<title>Termo de Aceite de Veículo</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 32px; color: #1e293b; max-width: 720px; margin: 0 auto; }
  h1 { font-size: 22px; margin-bottom: 4px; }
  h2 { font-size: 14px; font-weight: 600; margin-top: 24px; margin-bottom: 8px; color: #0f172a; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td { padding: 4px 0; vertical-align: top; }
  td:first-child { width: 140px; color: #64748b; }
  .signature-area { margin-top: 48px; padding-top: 16px; border-top: 1px solid #1e293b; }
  .footer { margin-top: 32px; font-size: 11px; color: #64748b; text-align: center; }
  @media print {
    body { padding: 0; }
    .no-print { display: none; }
  }
</style>
</head>
<body>
  <h1>Termo de Aceite de Veículo</h1>
  <p style="font-size: 12px; color: #64748b;">Emitido em ${hoje}</p>

  <h2>Cliente</h2>
  <table>
    <tr><td>Nome</td><td>${escapeHtml(cliente?.nome || '')}</td></tr>
    ${cliente?.cpfCnpj || cliente?.cpf ? `<tr><td>CPF/CNPJ</td><td>${escapeHtml(cliente?.cpfCnpj || cliente?.cpf)}</td></tr>` : ''}
    <tr><td>E-mail</td><td>${escapeHtml(cliente?.email || '')}</td></tr>
    <tr><td>Telefone</td><td>${escapeHtml(cliente?.telefone || '')}</td></tr>
  </table>

  <h2>Veículo</h2>
  <table>
    <tr><td>Modelo</td><td>${escapeHtml(veiculo?.modelo || '')}</td></tr>
    <tr><td>Cor</td><td>${escapeHtml(veiculo?.cor || '')}</td></tr>
    <tr><td>Ano</td><td>${escapeHtml(String(veiculo?.ano || ''))}</td></tr>
    <tr><td>Placa</td><td>${escapeHtml(veiculo?.placa || '')}</td></tr>
    <tr><td>Chassi</td><td style="font-family: monospace;">${escapeHtml(veiculo?.chassi || '')}</td></tr>
    <tr><td>Vendedor</td><td>${escapeHtml(veiculo?.vendedor || '')}</td></tr>
  </table>

  <h2>Declaração</h2>
  <p style="font-size: 12px; line-height: 1.6;">
    Declaro que recebi o veículo acima descrito em perfeitas condições de
    funcionamento e, após realização da entrega técnica e da checklist
    de itens. Estou ciente dos termos de garantia e do manual do proprietrio.
  </p>

  <div class="signature-area">
    <div style="display: flex; justify-content: space-between; gap: 32px;">
      <div style="flex: 1; text-align: center;">
        <div style="border-top: 1px solid #1e293b; margin-top: 40px; padding-top: 4px; font-size: 11px;">
          ${escapeHtml(cliente?.nome || "Assinatura do cliente")}
        </div>
      </div>
      <div style="flex: 1; text-align: center;">
        <div style="border-top: 1px solid #1e293b; margin-top: 40px; padding-top: 4px; font-size: 11px;">
          Entregador responsável
        </div>
      </div>
    </div>
  </div>

  <div class="footer">
    Documento gerado eletronicamente pelo sistema de gestão de frota.
  </div>
</body>
</html>`
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
