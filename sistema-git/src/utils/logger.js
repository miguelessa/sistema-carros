



import { exportToCSV } from './csv'

export function criarLog({ tipo, acao, usuarioId, usuarioNome, recurso, recursoId, antes, depois, detalhes }) {
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    tipo,                                                                               
    acao,                                                                            
    usuarioId,
    usuarioNome,
    recurso,                                                          
    recursoId,
    antes,
    depois,
    detalhes,                                     
  }
}

const COLUNAS_LOG = [
  { key: 'timestamp', label: 'Data/Hora' },
  { key: 'tipo', label: 'Tipo' },
  { key: 'acao', label: "Ação" },
  { key: 'usuarioNome', label: "Usuário" },
  { key: 'recurso', label: 'Recurso' },
  { key: 'recursoId', label: 'ID' },
  { key: 'detalhes', label: 'Detalhes' },
  { key: 'antes', label: 'Antes' },
  { key: 'depois', label: 'Depois' },
]

export function exportarLogsCSV(logs) {
  const data = new Date().toISOString().slice(0, 10)

  const achatados = logs.map(l => ({
    ...l,
    antes: l.antes ? JSON.stringify(l.antes) : '',
    depois: l.depois ? JSON.stringify(l.depois) : '',
  }))
  exportToCSV(`logs_${data}`, COLUNAS_LOG, achatados)
}

export const JANELA_RETENCAO_MS = 72 * 60 * 60 * 1000
