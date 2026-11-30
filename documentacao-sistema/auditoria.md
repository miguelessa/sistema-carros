# Auditoria de segurança — Gestão de Frota

**Data:** 29/11/2026  
**Classificação:** documento preparado para publicação, sem credenciais ou dados de clientes.  
**Objeto:** código distribuído em `sistema-git/`, seus scripts SQL, autenticação, arquivos e rotinas administrativas.  
**Tipo de trabalho:** revisão técnica de código, correção e testes de controles. Não é certificação nem teste de intrusão integral da infraestrutura.

> [!IMPORTANT]
> **Uso educacional e instalação independente:** o autor não utilizará o sistema em produção nem fornecerá seu Supabase como backend compartilhado. Cada pessoa que quiser executar o projeto deve criar seu próprio Supabase e aplicar nele os scripts, as funções e as configurações documentadas. A implantação no ambiente pessoal do autor não é requisito para este portfólio. As pendências de implantação deste relatório se aplicam a cada instalação que for colocada em uso; não significam ausência das correções no repositório.

**Por que essa auditoria existe?** Criei o sistema para estudar cibersegurança na prática. Aqui reuni o que encontrei nas revisões, como corrigi os problemas e quais testes fiz. Esta é a versão final do projeto, com testes de código concluídos e disponível para implantação em empresas. O documento separa esses resultados das configurações e verificações necessárias no ambiente de cada instalação.

> [!WARNING]
> A versão final do código não equivale a uma instalação certificada ou pronta sem configuração. Antes do uso com dados reais, revise o [aviso de uso](../sistema-git/AVISO-DE-USO.md), trate os pontos de hospedagem identificados na conferência posterior e valide o ambiente completo.

## 1. Parecer executivo

Foram identificados problemas de autorização, proteção de arquivos, integridade de registros e exportação. As correções históricas foram consolidadas e as nove prioridades da versão anterior deste relatório foram revistas. Nesta rodada, foram acrescentados controles no servidor para sessão e permissões, conclusão transacional de entregas, recibos individuais de notificações, backend administrativo e configuração de retenção.

**Situação do código:** alterações aplicadas à versão de uso interno e à distribuição sanitizada. As duas passaram por 35 testes automatizados e build; a distribuição também passou por instalação limpa. A consulta npm audit retornou zero alertas conhecidos na data desta revisão.

**Registro do ambiente usado na revisão:** o hardening não foi implantado definitivamente no Supabase pessoal do autor, que não será utilizado para operação do sistema. O ensaio de compatibilidade foi executado em transação com ROLLBACK. A tentativa de COMMIT foi rejeitada pela revisão automática de aprovação por exigir autorização explícita para alteração ampla no banco remoto. As duas novas Edge Functions não foram implantadas, pois dependem desse SQL. Publicar arquivos no GitHub não aplica as proteções ao ambiente.

**Serviço solicitado:** Daybreak Defense Factory foi consultado, mas o acesso ao workspace foi negado. A configuração de acesso foi aberta. Não houve execução de scan Daybreak nesta rodada; as conclusões abaixo vêm da análise local, dos testes e do ensaio transacional identificado.

A versão final está disponível para implantação empresarial. Esta revisão registra os testes concluídos sobre o código e não atesta uma infraestrutura de produção específica. Cada empresa deverá aplicar os controles, configurar os serviços e conferir o funcionamento no próprio ambiente antes de iniciar a operação.

## 2. Escopo e método

A aplicação usa React/Vite, Supabase Auth, PostgreSQL/Data API e Storage. O navegador é uma origem não confiável: ocultar um botão não impede chamadas diretas à API. Por isso, as regras de acesso precisam existir no banco ou no backend.

Ativos examinados: identidade e autoridade das contas; contatos e documentos de clientes; veículos, fotos e assinaturas; vínculos de entregadores; agenda, serviços e estimativas; notificações; logs e histórico operacional.

Foram examinados os scripts SQL distribuídos, serviços de acesso a dados, autenticação, geração de documentos, CSV, conclusão de entregas, rotinas administrativas e dependências do lockfile. Houve revisão independente local das correções mais sensíveis. As preocupações confirmadas nessa revisão foram corrigidas e os testes relevantes foram repetidos.

| Procedimento | Evidência obtida | Limite |
| --- | --- | --- |
| Leitura do código e rastreamento das operações | Fronteira de autorização e regras implementadas | Não prova que o ambiente usa esses arquivos |
| PostgreSQL descartável com PGlite | RLS, privilégios, triggers, transações e operações legítimas/negadas | Identidade, Auth e catálogo Storage preparados para os testes |
| Handlers reais das Edge Functions com SDK substituído | Rejeição de sessão inválida, autoridade, senha e exportação | Não é integração completa com Supabase Auth ou destino externo |
| AuthProvider real com React e respostas atrasadas | Troca de conta não aceita perfil antigo nem logout atrasado | Não reproduz todos os navegadores e condições de rede |
| Ensaio no banco conectado com ROLLBACK | Compatibilidade dos scripts e privilégios consultados | Nenhuma alteração ficou implantada |
| Build, instalação limpa e npm audit | Compilação e estado das dependências na consulta | Não exclui falhas desconhecidas ou de configuração |

Não foram usados dados reais para exploração, criadas contas reais de teste ou alteradas senhas de usuários. Infraestrutura, recuperação de backup, configuração completa de Auth, desempenho sob carga e todas as telas não receberam validação ponta a ponta.

O antigo arquivo de ambiente privado não integra os achados desta auditoria da distribuição.

## 3. Critérios e leitura dos resultados

A avaliação é qualitativa, sem pontuação CVSS inventada.

- **Alto:** possibilidade de ampliar autoridade, adulterar registros relevantes ou acessar informação sensível fora do escopo.
- **Médio:** quebra de integridade ou acesso com alcance mais delimitado, ou dependente de ação adicional.
- **Baixo / melhoria:** redução de exposição ou confiabilidade sem caminho de exploração confirmado.
- **Implementado e testado:** controle presente no código com evidência nos limites declarados.
- **Pendente de implantação/configuração:** código disponível, mas proteção operacional ainda não demonstrada.

A gravidade original não é o risco residual após implantação. Um alerta de ferramenta também não comprova, sozinho, exploração na aplicação.

## 4. Registro consolidado dos achados

| ID | Risco original | Problema | Correção disponível e evidência |
| --- | --- | --- | --- |
| SEG-01 | Alto | Alteração indevida de perfil, nível, ativação ou permissões | Autoridade administrativa verificada no banco e trigger de campos protegidos; helpers sem promoção por e-mail |
| SEG-02 | Alto | Entregador altera veículo além da sua responsabilidade | Atribuição confirmada, proteção de colunas e conclusão exclusivamente pela RPC autorizada |
| SEG-03 | Alto, condicionado à configuração | Comprovantes/documentos dependem de acesso público | Buckets privados, policies por vínculo e obtenção autenticada de arquivos |
| SEG-04 | Médio | Vínculo criado pelo próprio entregador libera dados de cliente | Autorização estabelecida pela equipe, coerência cliente/veículo e proibição de autoatribuição |
| SEG-05 | Médio | Conta inativa ou sessão antiga conserva operações | Conta ativa, sessão de aplicação e existência de sessão Auth verificadas no servidor |
| SEG-06 | Médio | Destinatário altera comunicação administrativa | Escrita de conteúdo bloqueada; leitura registrada por usuário em tabela própria |
| SEG-07 | Médio | Cliente reescreve, apaga ou falsifica auditoria | Escrita direta bloqueada; triggers e eventos de cliente separados por origem |
| SEG-08 | Médio, condicionado ao uso da planilha | Conteúdo textual vira fórmula no CSV | Neutralização dos prefixos de fórmula e escape de células |
| SEG-09 | Dependente do advisory e da exposição | Dependências de ferramentas com alertas conhecidos | Vite/esbuild e transitivas atualizados; lockfile e consulta npm audit sem alertas nesta rodada |

### SEG-01 — Autoridade administrativa

A falha era confiar em interface ou políticas permissivas para campos que definem autoridade. As regras agora usam identidade, perfil, nível e conta ativa do banco. O próprio usuário não pode promover seu perfil por atualização direta. Listas privilegiadas são administrativas.

A revisão adicional retirou concessões implícitas das permissões granulares e a execução autenticada do helper legado de recuperação de perfil. A ausência de perfil válido resulta em negação. Contas com permissões vazias precisam de configuração explícita pelo administrador.

**Fontes:** [security_hardening.sql](../sistema-git/supabase/security_hardening.sql), [authorization_hardening.sql](../sistema-git/supabase/authorization_hardening.sql), [residual_hardening.sql](../sistema-git/supabase/residual_hardening.sql), [permissoes.js](../sistema-git/src/utils/permissoes.js).

### SEG-02 e SEG-04 — Veículos, clientes e atribuição

O vínculo criado pelo próprio entregador não pode servir como autorização. A equipe confirma a atribuição pela RPC; cliente e veículo devem corresponder. Trocar responsável revoga as autorizações anteriores sem apagar o histórico. Atribuições legadas precisam de confirmação explícita.

A conclusão exige veículo pronto, vínculo autorizado, permissão, checklist obrigatório, foto existente no bucket correto, assinatura no formato esperado, nome e avaliações. Transições diretas para Entregue e alteração direta de provas de conclusão são bloqueadas para os papéis da Data API, inclusive equipe interna. A RPC de confiança aplica essas alterações em transação.

A validação do prefixo da assinatura não certifica identidade, consentimento ou validade jurídica. A assinatura desenhada não é assinatura digital certificada.

**Fontes:** scripts de autorização e residual; [deliveryCompletion.js](../sistema-git/src/utils/deliveryCompletion.js); testes SQL e de novas tentativas.

### SEG-03 — Arquivos

Os fluxos usam `storage_path` e Storage privado. A interface obtém Blob autenticado para prévia e download; não depende de URL pública permanente. O campo legado `url_publica` deixa de ser obrigatório.

Tornar o bucket privado não recupera cópias previamente obtidas. URLs assinadas já emitidas e arquivos ausentes precisam ser avaliados conforme sua validade e estado real. A revisão não demonstrou download anônimo de arquivos reais.

**Fontes:** [storage.js](../sistema-git/src/services/storage.js), [EntregaDetalhes.jsx](../sistema-git/src/pages/EntregaDetalhes.jsx), scripts de hardening.

### SEG-05 — Conta ativa e sessão

A aplicação passa a manter sessão de servidor vinculada ao `session_id` assinado do Supabase Auth. O acesso exige perfil ativo, registro não revogado, atividade em até cinco minutos e sessão correspondente em `auth.sessions`.

Atualizar o token ou reabrir a página com o mesmo identificador não revive sessão expirada. Desativar a conta ou redefinir senha pelo backend administrativo revoga as sessões de aplicação anteriores. A interface mantém aviso central aos quatro minutos; apenas OK renova o prazo depois do aviso.

**Limite:** atividade é informada pelo cliente. Um atacante que possua um token válido pode enviar atividade deliberada; o controle é de inatividade, não prova de presença humana. Não foram adicionados limite absoluto de duração nem MFA. Revogação protege as operações abrangidas, não desfaz dados já baixados.

### SEG-06 — Notificações

Destinatários não podem editar título, corpo, destinatário ou escopo. O estado de leitura deixa de ser compartilhado: cada usuário tem seu próprio recibo, criado por RPC após verificar destinatário e sessão. Não é importado o valor coletivo antigo como prova de leitura individual.

A ação de marcar todas trabalha com o lote carregado, limitado a 500 avisos. Não equivale a marcar um histórico ilimitado.

### SEG-07 — Auditoria e dados pessoais

Logs de mudança são produzidos por triggers com identidade e horário do servidor. Eventos enviados pelo navegador são identificados como `cliente_nao_verificado` e não aceitam cópia arbitrária de detalhes como auditoria de mudança.

Novos snapshots removem campos pessoais definidos, como assinatura, nome, e-mail, telefone e observações no primeiro nível. Novos backups de logs em localStorage foram interrompidos.

Isso é minimização, não anonimização: nome do autor, identificadores, placa e conteúdo em estruturas não cobertas ainda podem identificar pessoas. Logs antigos e backups locais existentes não foram apagados nem reescritos. Administradores do banco continuam com autoridade sobre a trilha.

### SEG-08 e SEG-09 — Exportações e dependências

O exportador CSV neutraliza strings iniciadas por operadores de fórmula, inclusive depois de espaços/BOM, e escapa aspas e separadores. O impacto depende do programa de planilhas; não foi comprovada execução de código no sistema operacional.

O lockfile resolve Vite 6.4.6; a biblioteca Supabase usada pelo cliente e pelas funções está fixada em 2.111.0. O resultado npm audit é temporal e precisa ser renovado. Não significa que o aplicativo esteja livre de vulnerabilidades.

## 5. Controles acrescentados nesta revisão

| Controle | Implementação | Resultado e limite |
| --- | --- | --- |
| Permissões por operação | `has_permission` e triggers em clientes, documentos, veículos, serviços, agenda e entregas | Regras efetivas no servidor para as chaves existentes; RLS continua limitando linhas |
| Administração de Auth | Edge Function `admin-users` | Valida identidade, sessão e administrador antes da chave privilegiada; senha 12–128 caracteres; limite compartilhado de 10 operações administrativas/minuto |
| Redefinição de senha | Revogação de sessões de aplicação antes da troca | Sessão antiga perde acesso; falha da troca pode exigir novo login sem alterar a senha |
| Criação de conta | Backend configura perfil comum com permissões vazias | Não cria administrador automaticamente; criação administrativa confirma o e-mail por decisão do administrador |
| Recibos de leitura | `notificacao_leituras` e RPC | Leitura independente e não forjável para outro usuário |
| Conclusão de entrega | RPC com bloqueio de linhas e identificador de tentativa | Metadados, veículo e entrega confirmados juntos; repetição da mesma tentativa não duplica registros |
| Upload e falha de rede | Reutilização da tentativa e compensação após rollback confirmado | Resposta ambígua conserva arquivos para nova tentativa; não há exclusão automática de órfãos |
| Retenção | Cinco campos administrativos, vazios inicialmente | Salva referência de prazo; não executa nem agenda exclusão |
| Exportação externa | `audit-export`, HTTPS, SHA-256 e HMAC | Destino apenas por segredo do servidor; sem destino configurado não envia dados |
| Verificações contínuas | Workflow GitHub Actions com permissões de leitura e ações fixadas por SHA | Instalação, testes, build, audit e sintaxe; resultado remoto da execução deve ser acompanhado no GitHub |

O cache de novas tentativas de upload é temporário na memória e limitado a 20 tentativas pendentes. Os campos ficam bloqueados após iniciar a tentativa para não misturar arquivos e metadados. Fechar a página perde esse cache; anexos sem referência podem exigir conferência manual. A atomicidade do PostgreSQL não inclui os objetos binários do Storage.

As funções privilegiadas públicas recebem revisão de EXECUTE; acesso anônimo e execução direta de funções de trigger são retirados. Dois helpers de atualização de horário recebem `search_path` fixo. Os avisos do advisor foram usados como indicação de configuração; não foram apresentados como explorações independentes confirmadas.

## 6. Validação realizada

**Resultado:** 35 testes aprovados em cada cópia; builds aprovados. Instalação limpa da distribuição com `npm ci --ignore-scripts` aprovada. npm audit retornou zero vulnerabilidades conhecidas.

| Arquivo | Cobertura principal |
| --- | --- |
| [authorization.test.js](../sistema-git/tests/authorization.test.js) | Atribuição, acesso indevido, contas inativas, notificações e logs |
| [residualSecurity.test.js](../sistema-git/tests/residualSecurity.test.js) | Aplicação repetida do SQL, permissões, recibos, retenção, sessão, revogação, rollback e idempotência |
| [deliveryCompletion.test.js](../sistema-git/tests/deliveryCompletion.test.js) | Resposta perdida, compensação de upload e troca de arquivos após falha parcial |
| [authRace.test.js](../sistema-git/tests/authRace.test.js) | Perfil e logout atrasados durante troca de conta |
| [backendFunctions.test.js](../sistema-git/tests/backendFunctions.test.js) | Autorização das funções, senha, revogação e configuração de exportação |
| Demais testes | Inatividade, perfis, ordenação, Kanban, parser e tempos operacionais |

O ensaio no banco conectado confirmou, dentro de transação desfeita: escrita direta em fotos negada a authenticated; UPDATE direto de logs negado; execução anônima da conclusão negada; catálogo obrigatório do checklist presente. Isso comprova compatibilidade dessa execução, não implantação ou todos os caminhos de acesso.

Os testes de idempotência repetem a operação e enfileiram solicitações no banco descartável. Não constituem teste de carga concorrente com várias conexões de produção. Testes de Edge Functions substituem o SDK e não criam contas no fornecedor. Não houve validação completa da hospedagem, SMTP, recuperação de backup ou destino de logs.

Reprodução local:

```sh
npm ci --ignore-scripts
npm test
npm run build
npm audit
node --check supabase/functions/admin-users/index.ts
node --check supabase/functions/audit-export/index.ts
```

Use Node.js 22.18 ou superior. As identidades sintéticas dos testes ficam no banco descartável e não são contas de demonstração instaladas no sistema.

## 7. Revisão das nove prioridades anteriores

| Ref. | Prioridade | Tema | Tratamento e situação atual | Critério para encerrar a pendência operacional |
| --- | --- | --- | --- | --- |
| R-01 | P0 | Aplicar hardening no destino | Scripts compatíveis no ensaio; implantação a cargo de cada instalação. O Supabase pessoal do autor não é destino operacional | Aplicar scripts e validar acessos no Supabase de quem executar o sistema |
| R-02 | P1 | Permissões granulares | Regras no banco e frontend; testes permitidos/negados. **Implementado, depende de R-01** | Administrador revisar concessões e testar cada perfil |
| R-03 | P1 | Inatividade só no navegador | Sessão de servidor, revogação e consulta a auth.sessions. **Implementado, depende de R-01** | Confirmar expiração e novo login pela aplicação implantada |
| R-04 | P1 | Retenção de dados pessoais | Política configurável sem exclusão automática, conforme decisão do responsável; minimização de novos logs. **Implementado com decisão pendente** | Responsável definir prazos, base de retenção, acesso e descarte manual, incluindo backups |
| R-05 | P1 | Logs sob autoridade do banco | Exportação autenticada preparada. **Configuração externa pendente** | Definir destino independente, acesso separado, retenção e verificar recebimento/restauração |
| R-06 | P2 | Administração de Auth no cliente | Operações privilegiadas movidas para Edge Function. **Implementado, deploy pendente** | Implantar SQL/função e validar criação/reset controlados |
| R-07 | P2 | Leitura coletiva compartilhada | Recibos individuais por usuário. **Implementado, depende de R-01** | Confirmar duas contas lendo o mesmo aviso sem interferência |
| R-08 | P2 | Conclusão parcial e duplicações | RPC transacional, tentativa idempotente e compensação. **Implementado, depende de R-01** | Validar Storage real, falha de rede e repetição no ambiente |
| R-09 | P2 | Testes e operação | Suíte de código concluída e CI aprovado. **Concluído no código; aceitação do ambiente a cargo da instalação** | Executar fluxo completo com perfis, funções implantadas e infraestrutura |

### Pendências que permanecem após o código

1. **Implantação:** enquanto R-01 estiver aberto, o ambiente não deve ser declarado remediado por este documento.
2. **Destino externo dos logs:** SHA-256 detecta alteração quando comparado com referência confiável; sozinho não prova autoria. HMAC depende de segredo protegido. A solução não oferece WORM nem retenção independente automaticamente.
3. **Exportação:** o endpoint entrega até 1000 registros por lote, com cursor por ID. Não é coleta contínua nem snapshot consistente durante gravações concorrentes. Para cópia completa, controlar paginação, deduplicação e conferência; não tratar um lote como backup integral.
4. **Retenção:** nenhum prazo foi inventado. Fotos, assinaturas, documentos, logs e backups continuam sob decisão do responsável. Não há tarefa automática de expurgo.
5. **Auth:** a inspeção do advisor apontou proteção contra senhas vazadas desativada. Habilitação e eventual disponibilidade no plano precisam ser verificadas no painel. MFA, SMTP e políticas gerais de senha não foram integralmente auditados.
6. **Operação:** confirmar backup e restauração, revisar índices/carga e concluir testes com Storage e Auth reais. Arquivos já baixados, cópias antigas e logs preexistentes permanecem fora da revogação retroativa.
7. **Daybreak:** liberar acesso ao workspace para realizar uma avaliação pelo serviço solicitado.

Esses itens têm naturezas diferentes: falha de código, configuração, decisão de tratamento de dados ou evidência ainda ausente. Não são apresentados como vulnerabilidades exploradas sem comprovação.

## 8. Implantação e aceitação

**Instalação vazia:** `schema.sql` → `application_tables.sql` → `security_hardening.sql` → `operational_tracking.sql` → `authorization_hardening.sql` → `residual_hardening.sql`.

**Instalação existente:** revisar esquema e administrador, obter backup recuperável e aplicar atualizações compatíveis. Não reaplicar indiscriminadamente os arquivos de criação. Os scripts de hardening são transacionais, mas alteram acesso e exigem planejamento de retorno e novo login dos usuários.

Implantar `admin-users` e `audit-export` com verificação JWT habilitada. A chave privilegiada fica apenas no ambiente de servidor; nunca em variáveis VITE. `AUDIT_EXPORT_URL` e `AUDIT_EXPORT_HMAC_KEY` são opcionais até a definição do destino externo.

Antes de retomar uso com dados reais:

- Confirmar administrador ativo, novo login e concessões explícitas aos demais perfis.
- Confirmar atribuições antigas; testar usuário autorizado, não atribuído, inativo e sem a permissão da operação.
- Confirmar expiração após cinco minutos sem atividade e bloqueio de sessão revogada.
- Concluir entrega, repetir a mesma tentativa e conferir fotos, assinatura, checklist e horário.
- Testar avisos coletivos com duas identidades e conferir registros de auditoria.
- Validar funções administrativas, exportação por lotes e recuperação dos backups com processo controlado.

## 9. Responsabilidade e manutenção

O administrador da instalação controla implantação, acessos e concessões. O responsável pelos dados define retenção, descarte e destino externo. A manutenção deve revisar dependências, resultados de CI, políticas e testes a cada alteração relevante.

Este documento substitui os relatórios anteriores de revisão e correções. Deve ser atualizado com evidência de implantação e aceitação quando essas etapas forem concluídas. O [guia do sistema](guia-do-sistema.md) descreve funcionalidades e operação; o [README](README.md) contém a instalação.

## 10. Conferência posterior de configuração

Uma leitura posterior identificou dois pontos que não devem ser tratados como corrigidos nesta auditoria: Content-Type text/html aplicado globalmente em vercel.json e necessidade de revisar a CSP do index.html, incluindo prévias com Blob e frame-ancestors em header HTTP. O detalhamento está no aviso de uso. Esta atualização registra os pontos e não altera o código dessas configurações nem comprova exploração em produção.

Os resultados históricos dos testes permanecem os descritos na seção 6. Antes da operação empresarial, é necessário resolver esses pontos e validar a instalação no destino. O scan Daybreak continua não executado; este aviso não muda esse estado.
