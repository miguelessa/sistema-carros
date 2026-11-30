
export const PERMISSOES = [
  { key: 'veiculo.alterar_pacote', label: "Alterar pacote de estética (Prata/Gold/Diamante)" },
  { key: 'veiculo.alterar_status', label: "Alterar status do veículo (Em serviço/Atrasado/Pronto)" },
  { key: 'cliente.editar', label: "Editar dados de clientes" },
  { key: 'cliente.excluir', label: "Excluir clientes" },
  { key: 'entrega.iniciar', label: "Iniciar entrega (entregador)" },
  { key: 'entrega.concluir', label: "Concluir entrega (entregador)" },
]


export const PERMISSOES_PADRAO_OPERADOR = ['veiculo.alterar_pacote','veiculo.alterar_status']


export const PERMISSOES_PADRAO_SUPERVISOR = [...PERMISSOES_PADRAO_OPERADOR,'cliente.editar','cliente.excluir']


export const PERMISSOES_PADRAO_ENTREGADOR = ['entrega.iniciar','entrega.concluir']


export function permissoesPadraoPorPerfil(perfil) {
  if (perfil === 'supervisor') return [...PERMISSOES_PADRAO_SUPERVISOR]
  if (perfil === 'operador') return [...PERMISSOES_PADRAO_OPERADOR]
  if (perfil === 'entregador') return [...PERMISSOES_PADRAO_ENTREGADOR]
  return []
}


const KEY_SET = new Set(PERMISSOES.map(p => p.key))

export function chaveValida(chave) {
  return KEY_SET.has(chave)
}


export function normalizarPermissoes(raw) {
  if (!raw) return []
  if (Array.isArray(raw)) return raw.filter(chaveValida)
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.filter(chaveValida) : []
    } catch {
      return []
    }
  }
  return []
}


export function temPermissao(user,chave) {
  if(user?.ativo!==true || !chaveValida(chave))return false
  if(user.nivel==='admin' && user.perfil==='operador')return true
  return permissoesPadraoPorPerfil(user.perfil).includes(chave) && normalizarPermissoes(user.permissoes).includes(chave)
}

export function permissoesPadrao() {
  return [...PERMISSOES_PADRAO_OPERADOR]
}
