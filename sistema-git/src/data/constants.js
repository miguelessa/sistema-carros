


export const statusVeiculo = ['Atrasado', "Em serviço", 'Pronto', 'Entregue']


export const statusVeiculoOperador = ["Em serviço", 'Atrasado', 'Pronto']


export const statusVeiculoEntregador = ['Pronto', 'Entregue']

export const statusEntrega = ['Pendente', "Em preparação", "Em rota", 'Entregue', 'Atrasado', 'Cancelado']


export const statusCliente = ['Prioridade', 'Interesse', 'Ativo', 'Inativo']

export const statusAgenda = ['pendente', 'concluido']

export const tiposSolicitacao = ['reagendar', 'reverter_entrega', 'corrigir_dados', 'outro']

export const perfis = ['operador', 'entregador', 'admin', 'supervisor']

export const tipoVenda = ['Direta', 'Varejo']

export const pacotesEstetica = ['Prata', 'Gold', 'Diamante']

export const vendedores = ['Vendas diretas', 'Varejo']

export const modelos = [
  "BYD Dolphin",
  "BYD Dolphin Plus",
  "BYD Dolphin Mini",
  "BYD Seal",
  "BYD Seal DM-i",
  "BYD Han EV",
  "BYD Yuan Plus",
  "BYD Yuan Pro",
  "BYD Song Plus DM-i",
  "BYD Tan EV",
]

export const cores = [
  "Branco Atlantis",
  "Branco Cristal",
  "Branco Polar",
  "Preto Auroras",
  "Preto Premium",
  "Cinza Cyber",
  "Cinza Metal",
  "Prata Lunar",
  "Azul Atlântico",
  "Azul Boreal",
  "Vermelho Flame",
  "Vermelho Magma",
  "Amarelo Solar",
  "Verde Floresta",
]

export const ufs = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA',
  'MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN',
  'RS','RO','RR','SC','SP','SE','TO',
]






export const checklistPdi = [
  "Modo Transporte Desativado",
  "Sem Avarias",
  "Capa/Laço",
  "Limpeza e Higienização",
  "Polimento para veículo nas cores preta e azul",
  "Ar condicionado",
  "Multimídia",
  "Luzes / Painel",
  "Funcionamento dos vidros, teto solar, travas de segurança, bancos e rolantes",
  "Reservatório do limpador de parabrisa abastecido",
  "Calibração dos pneus",
]

export const checklistEquipamentos = [
  "Chave reserva e principal",
  'Tapetes',
  "Wallbox ou carregador portátil",
  "KIT SOS",
  "Carregamento mínimo 80%",
  "Ativação do APP",
  "Limpador de parabrisa definitivo",
  "Atualização do APP multimídia",
]

export const checklistDocumentacao = [
  "NF's",
  'Seguro',
  'Emplacamento',
  "Manual (Guia rápido, manual, garantia e certificado)",
]

export const checklistAcessorios = [
  "Cliente solicitou instalação de acessórios?",
]


export const checklistTopicos = [
  { id: 'pdi', label: "Condições do veículo (P.D.I)", itens: checklistPdi },
  { id: 'equipamentos', label: 'Equipamentos', itens: checklistEquipamentos },
  { id: 'documentacao', label: "Documentação", itens: checklistDocumentacao },
  { id: 'acessorios', label: "Acessórios", itens: checklistAcessorios, especial: true },
]
