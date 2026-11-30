# Por dentro do sistema

Aqui você encontra o que o sistema faz, como os perfis se dividem e como acompanhar os serviços e as entregas. O texto acompanha a versão final de 29/11/2026, com testes de código concluídos e disponível para implantação em empresas. Se quiser ver as falhas encontradas, as correções e os testes de segurança, dá uma olhada na [auditoria](auditoria.md).

## 1. Visão geral

Criei o sistema como um laboratório de cibersegurança. Carros, clientes, serviços e entregas são o cenário que uso para estudar as regras de acesso, encontrar falhas e testar as correções. Usa React/Vite no navegador e Supabase para autenticação, banco, arquivos e atualizações de serviços. Exige conexão e uma instalação Supabase própria; não há acesso demonstrativo ou operação offline dos dados.

| Área | Funcionalidades disponíveis | Limites e integrações |
| --- | --- | --- |
| Acesso | Login com senha, sessão e perfis | Requer usuários e banco configurados |
| Painel | Indicadores e gráficos de veículos, clientes e entregas | Há percentuais/séries ilustrativos; não é analytics auditado |
| Veículos | Cadastro, busca, filtros, edição, estado e CSV | Operações efetivas dependem de RLS |
| Clientes | Cadastro, contatos e documento em tabela separada | Documento restrito ao supervisor no fluxo de clientes |
| Serviços | Lavagem, película, polimento, vitrificação e pacotes | Controle interno, sem integração com prestadores |
| Agenda | Compromissos e quadros Kanban | Não inclui roteamento, mapas ou rastreamento GPS |
| Entregas | Atribuição, início e conclusão com checklist, fotos, assinatura e avaliação | Assinatura desenhada não é assinatura digital certificada |
| Documentos | Termo de aceite para impressão/download | Não emite documento fiscal |
| NF-e | Parser local de texto e serviços de upload | Não consulta SEFAZ, não faz OCR nem valida assinatura XML; upload não possui tela completa integrada |
| Notificações | Avisos internos individuais e coletivos | Sem push ou e-mail; leitura individual por destinatário |
| Administração | Perfis, ativação e configuração de permissões | Criação e redefinição pelo backend admin-users, após implantação |
| Auditoria | Consulta, histórico operacional e exportação | Não é armazenamento WORM; administrador do banco mantém autoridade |
| Interface | Tema claro/escuro, navegação responsiva e recursos PWA | Instalação depende do navegador; PWA não torna o banco acessível offline |

O inventário descreve o código presente. Não significa que todos os fluxos tenham sido validados ponta a ponta em produção.

## 2. Perfis e acesso

O administrador é um usuário de perfil `operador` com nível `admin`; não existe perfil separado de gerente. A gestão usa administrador ou supervisor. A conta deve estar ativa. A distribuição não promove contas por e-mail fixo.

Esta matriz descreve a **interface**. Policies e privilégios do banco decidem o que uma chamada direta à API pode executar.

| Recurso | Administrador | Operador | Supervisor | Entregador |
| --- | --- | --- | --- | --- |
| Painel administrativo, usuários e ativação | Sim | Não | Não | Não |
| Dashboard | Rota disponível, fora do menu principal | Sim | Sim | Resumo próprio |
| Veículos/estoque | Rota disponível | Cadastro e edição operacional | Cadastro e edição | Consulta do fluxo de veículos prontos |
| Visão detalhada | Rota disponível | Consulta; pacote conforme permissão | Edição; pacote conforme permissão | Sem menu |
| Serviços e pacotes | Rota disponível | Edição | Edição | Sem menu |
| Confirmar/trocar entregador na visão detalhada | Sim, acessando a rota | Sim | Sim | Não |
| Configurar estimativas | Sim, acessando Serviços | Não | Sim | Não |
| Clientes | Rota redireciona ao painel administrativo | Consulta | Cadastro, edição e exclusão | Consulta conforme vínculo autorizado |
| CPF/CNPJ na tela de clientes | Não exibido por essa tela | Não | Sim | Não |
| Agenda/início/conclusão de entrega | Sem menu próprio | Sem menu próprio | Consulta de entregues | Fluxo das entregas atribuídas |
| Fotos, assinatura e checklist de entregues | Sem menu próprio | Sem menu próprio | Consulta | Conforme autorização da entrega |
| Solicitação de reversão/correção | Sem botão próprio | Sem botão próprio | Sem botão na tela Entregues | Sim |
| Logs | Administração/consulta | Sem menu | Consulta | Sem menu |
| Notificações | Consulta e envio | Consulta | Consulta | Consulta |

Fontes: [rotas](../sistema-git/src/App.jsx), [menus](../sistema-git/src/components/Sidebar.jsx), [papéis](../sistema-git/src/utils/roles.js) e [scripts SQL](../sistema-git/supabase/).

### Regras após aplicar todos os scripts

- A equipe interna mantém operações de veículos, serviços, agenda e entregas conforme suas policies. Alterar autoridade de usuários é reservado ao administrador.
- Entregadores só criam agenda/entrega para um veículo cuja atribuição foi confirmada pela equipe. Não podem trocar cliente, veículo, responsável ou marcador de autorização por conta própria.
- A conclusão pelo entregador permite a transição Pronto → Entregue com campos de conclusão. Não permite alterar dados cadastrais ou reescrever a assinatura de um veículo já entregue.
- Dados de clientes exigem vínculo autorizado e coerente com o veículo; CPF/CNPJ tem regra própria em tabela separada.
- Contas inativas não conservam acesso às tabelas e arquivos abrangidos pelas guardas de conta ativa.
- Destinatários registram seu próprio recibo de leitura pela RPC; não editam a notificação. Auditoria de dados é gravada por triggers; eventos declarados pelo cliente têm identificação própria.
- Estimativas são alteradas somente por supervisor/administrador. Histórico operacional é consultado pela equipe ou pelo autor da ação, conforme RLS.

### Permissões granulares

O catálogo contém `veiculo.alterar_pacote`, `veiculo.alterar_status`, `cliente.editar`, `cliente.excluir`, `entrega.iniciar` e `entrega.concluir`.

As permissões são concessões explícitas, limitadas pelo perfil e verificadas no banco. O administrador ativo possui autoridade administrativa; as demais contas começam sem concessões implícitas. O painel de permissões permite conceder as operações adequadas ao perfil.

| Perfil | Chaves que podem ser concedidas |
| --- | --- |
| Operador | veiculo.alterar_pacote, veiculo.alterar_status |
| Supervisor | As duas de veículo; cliente.editar e cliente.excluir |
| Entregador | entrega.iniciar e entrega.concluir |

A gravação de serviços exige as duas permissões de veículo. Criar/editar cliente e documento exige cliente.editar; exclusão exige cliente.excluir. Veículos verificam alteração de status e pacote; o cadastro exige ambas. Agenda e entregas do entregador exigem a chave do início/conclusão, além do vínculo autorizado. As concessões não ampliam o conjunto de linhas permitido por RLS nem autorizam administração de usuários.

Alterações de campos não abrangidos por essas seis chaves continuam obedecendo às policies e regras do perfil; o catálogo não é uma permissão individual para cada coluna do sistema. Contas legadas com lista vazia precisam de revisão pelo administrador.

## 3. Atribuição e conclusão de entregas

1. A equipe abre **Detalhes do veículo → Entregador autorizado**.
2. Seleciona uma conta entregadora ativa e confirma a atribuição.
3. A RPC transacional confirma os vínculos do responsável e revoga autorizações anteriores desse veículo, preservando os registros históricos.
4. O entregador autorizado agenda e conclui pelo seu fluxo, com fotos, checklist, assinatura e avaliação.

Vínculos existentes antes do hardening precisam de confirmação explícita. Eles não são promovidos automaticamente a autorização confiável. A troca de responsável pode retirar do anterior o acesso aos dados e arquivos associados; preservação de registros não equivale a permissão contínua de consulta.

Arquivos são obtidos pelo Storage autenticado. O registro da foto usa `storage_path`, sem exigir URL pública. A conclusão usa uma RPC transacional para metadados, assinatura, veículo e entrega. O identificador da tentativa evita duplicação. Uploads de arquivos ocorrem antes: erro SQL confirmado aciona compensação; resposta de rede ambígua conserva os arquivos para repetição da mesma tentativa. Os campos ficam bloqueados após iniciar a tentativa. Fechar a página perde o cache temporário; anexos órfãos podem exigir conferência manual. Não existe exclusão automática.

## 4. Kanban, busca e ordenação

**Agenda:** Atrasados, Agendados e Concluídos. **Serviços:** A fazer, Em andamento e Concluídos. A movimentação ocorre pelas ações de edição/conclusão disponíveis no cartão; não se promete arrastar e soltar.

Até 20 cartões por coluna são renderizados inicialmente, com opção de mostrar mais. As consultas continuam limitadas ao conjunto carregado, normalmente até 500 registros por consulta; isso não representa paginação completa de toda a base.

Em **Entregues**, a ordem padrão é Mais recentes primeiro; existe Mais antigos primeiro. A referência prioriza conclusão, com fallback para assinatura, data de entrega, saída, atualização e cadastro conforme os dados disponíveis. Registros sem data válida ficam no final. Clientes são agrupados de acordo com a primeira entrega na ordem escolhida e os veículos seguem essa ordem dentro do grupo.

Serviços carrega dados resumidos sem assinaturas. Atualizações periódicas de logs são suspensas com a aba oculta. Não há benchmark de latência em produção que sustente garantia de desempenho.

## 5. Serviços, tempos e estimativas

Em Serviços, abra um veículo. **Concluir todos os serviços** finaliza as quatro etapas e o pacote ativo após confirmação. Pacotes não selecionados não são contratados nem concluídos por essa ação.

Mudanças individuais de etapa/pacote são salvas imediatamente. Fechar o painel não desfaz alterações já registradas; o botão Salvar continua disponível. Durante gravações, os controles bloqueiam novos envios.

Para medir execução:

1. Marque **Em andamento** ao iniciar.
2. **Pendente** interrompe o segmento em contagem; retomar continua acumulando tempo ativo.
3. **Concluído** encerra a medição.

Concluir sem início registrado grava a conclusão, mas não inventa duração ou horário retroativo.

Supervisores e administradores usam **Configurar estimativas**. Há um campo em minutos por etapa, pacote e agenda, aceitando de 1 a 10080. Campo vazio significa referência não definida; nenhuma duração é preenchida automaticamente.

A estimativa do serviço é capturada no primeiro início ou na conclusão direta. Alterar o padrão depois não reescreve a referência já capturada. O painel compara tempo ativo e estimativa; a atualização visual ocorre a cada 30 segundos com a aba visível. Horários persistidos são gerados no servidor.

Na agenda, previsão de conclusão é data/hora agendadas mais estimativa, no fuso de Brasília. A referência é capturada na criação e recalculada ao reagendar. É cumprimento do prazo agendado, não duração medida: agenda não possui um estado independente de início. Compromissos antigos sem estimativa não recebem previsão retroativa.

## 6. Histórico e supervisão

- **Histórico do veículo:** ações de serviços e agenda associadas ao veículo.
- **Histórico operacional:** últimas ações disponíveis à gestão no cabeçalho de Serviços.
- **Histórico e horários:** criação, edição, conclusão, reabertura e exclusão do compromisso, nos cartões de agenda.

São exibidas as últimas 50 ações disponíveis ao contexto, com horário, responsável e alterações. Serviços recebe atualizações pelo Supabase Realtime e oferece atualização manual.

O banco sincroniza veículo e conclusão de serviços na mesma transação. Um veículo entregue não retorna à preparação por essa sincronização. Gravações de serviços verificam versão para evitar salvar um painel desatualizado; quando necessário, reabra-o antes de tentar novamente.

O histórico registra gravações bem-sucedidas abrangidas pelas triggers, não cada busca, abertura de filtro ou requisição recusada. Não reconstrói execuções anteriores à ativação. Administradores do banco mantêm autoridade sobre os dados.

Atalhos de estética usam a gravação de serviços para manter histórico e veículo coerentes. Selecionar um pacote não conclui as etapas; concluir/reabrir é uma ação específica, registrada no servidor.

## 7. Inatividade e sessão

Antes do aviso, interação normal renova o prazo local. Após quatro minutos sem interação, uma janela centralizada bloqueia a interface, sem relógio ou contagem regressiva. Somente **OK**, inclusive sua ativação pelo teclado, confirma a continuidade e renova o prazo de cinco minutos; mover o mouse ou digitar não fecha o aviso.

Sem confirmação, a sessão local termina aos cinco minutos. Voltar após o prazo não reativa a sessão expirada. A confirmação é sincronizada entre abas da mesma conta.

Depois de aplicar residual_hardening.sql, o banco também exige sessão de aplicação com atividade em até cinco minutos, conta ativa e sessão Auth correspondente. Expiração, desativação e redefinição administrativa bloqueiam sessões antigas. Atualizar o token não reabre a mesma sessão expirada: é necessário novo login. Atividade continua sendo informada pelo cliente; isso não prova presença humana nem oferece limite absoluto de duração.

## 8. Integrações e evoluções possíveis

| Necessidade | Integração/implementação necessária |
| --- | --- |
| Roteamento, distância real e posição | Mapas/geocodificação e fonte autorizada de localização |
| NF-e estruturada ou fiscalmente validada | Leitura de XML com validação apropriada e serviço fiscal autorizado, conforme o caso |
| Avisos fora do sistema | Backend e provedor de e-mail/push |
| Criação/redefinição administrativa de contas | Backend admin-users incluído; exige implantação e configuração do ambiente |
| Métricas confiáveis de gestão | Agregações sobre dados reais, definições dos indicadores e validação das séries |
| Escala de dados | Paginação no servidor, índices e testes de carga representativos |
| Leitura de avisos por destinatário | Tabela de recibos incluída em residual_hardening.sql |

A tabela distingue integrações externas a desenvolver de controles incluídos que ainda exigem implantação. O sistema atual pode servir como controle operacional interno, mas não substitui emissão fiscal, rastreamento logístico ou assinatura digital certificada.

## 9. Instalação e estado verificável

Siga o [README](README.md) para instalar. A ordem SQL inclui `operational_tracking.sql` e termina com `residual_hardening.sql`. Cada empresa aplica os scripts e implanta as funções no próprio Supabase; o ambiente pessoal do autor não é fornecido como backend. O guia descreve o funcionamento com essa configuração completa.

Foram registrados 35 testes aprovados em cada versão e builds aprovados. O módulo operacional também possui registro anterior de testes transacionais com rollback para horários, estimativas e histórico. Isso não equivale a validar novamente toda implantação atual. Consulte a [auditoria consolidada](auditoria.md) para evidências e limites.

## 10. Dados e segurança

No painel administrativo, a aba Dados e segurança permite definir prazos de referência para fotos, assinaturas, documentos, logs e backups. Campos vazios significam prazo não definido. Salvar não apaga dados nem agenda exclusão.

A exportação de logs usa audit-export, exige administrador com sessão válida e entrega até 1000 registros por lote. next_cursor permite continuar pela API; a ação da interface baixa um lote, não um backup completo. Sem AUDIT_EXPORT_URL configurado no servidor, nenhuma cópia é enviada externamente. Com destino HTTPS e AUDIT_EXPORT_HMAC_KEY adequados, o backend pode enviar o lote autenticado. Destino independente, retenção e conferência continuam sob responsabilidade da instalação.

Os logs novos minimizam determinados campos pessoais; isso não anonimiza todos os registros nem altera dados antigos. Novas cópias de logs em localStorage foram interrompidas; arquivos e backups anteriores não foram apagados.