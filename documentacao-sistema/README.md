# Bora rodar ou implantar o sistema?

Aqui fica o passo a passo para colocar a versão final na sua máquina ou preparar a implantação na sua empresa. Os testes de código desta versão foram concluídos. Criei o projeto para praticar auditoria de cibersegurança, corrigir falhas e testar os controles usando uma aplicação de gestão de veículos como cenário.

O código está em [sistema-git](../sistema-git/). Para conhecer as funcionalidades, veja o [guia do sistema](guia-do-sistema.md). Para acompanhar as falhas e as correções, vá para a [auditoria](auditoria.md).

> [!IMPORTANT]
> Você precisa criar **seu próprio projeto Supabase** e configurar o backend nele. Meu Supabase pessoal não é compartilhado e não há contas prontas para usar. As correções estão nos arquivos do projeto; elas só passam a valer no seu banco depois de aplicar os scripts e as configurações.

> [!WARNING]
> Antes de usar com dados reais, leia o [aviso de uso](../sistema-git/AVISO-DE-USO.md). Os testes de código foram concluídos, mas há pontos de hospedagem a revisar e a instalação completa precisa ser configurada e validada. Uma nova revisão do código é recomendada antes de iniciar a operação.

## Primeiro, a configuração

1. Instale **Node.js 22.18 ou superior**, entre na pasta `sistema-git` e rode `npm ci --ignore-scripts`.
2. Crie um projeto Supabase. Em um banco vazio, execute os arquivos no SQL Editor nesta ordem:

   ```text
   supabase/schema.sql
   supabase/application_tables.sql
   supabase/security_hardening.sql
   supabase/operational_tracking.sql
   supabase/authorization_hardening.sql
   supabase/residual_hardening.sql
   ```

3. Copie `.env.example` para `.env` e preencha a URL e a chave pública anon/publishable do **seu** projeto. Chaves privilegiadas nunca vão em variáveis `VITE_*`, porque elas chegam ao navegador.
4. Crie e confirme sua conta pelo painel Authentication do Supabase. O perfil inicial é de entregador.
5. Para transformar sua conta no primeiro administrador, troque o e-mail abaixo pelo seu e execute no SQL Editor:

   ```sql
   update public.usuarios
   set perfil='operador', nivel='admin', ativo=true
   where email='seu-email@example.com';
   ```

6. Implante as Edge Functions `admin-users` e `audit-export`, com verificação JWT habilitada. Elas estão em `supabase/functions` e dependem dos scripts anteriores.
7. Rode `npm run dev` e abra o endereço que o Vite mostrar.

Sem configurar o Supabase, você consegue abrir a tela de login, mas ainda não consegue usar o painel. Depois de entrar como administrador, configure as permissões das outras contas. A atribuição de um entregador fica em **Detalhes do veículo → Entregador autorizado**.

## Comandos do dia a dia

Rode dentro de `sistema-git`:

| Comando | Para que serve |
| --- | --- |
| `npm run dev` | Abrir o projeto em desenvolvimento |
| `npm test` | Rodar os testes, incluindo regras de acesso em um banco descartável |
| `npm run build` | Gerar o build |
| `npm run preview` | Conferir o build localmente |
| `npm audit` | Consultar alertas conhecidos nas dependências |

O servidor de desenvolvimento é para trabalhar localmente. Se decidir hospedar o sistema, prepare uma configuração de produção.

## Já tem um banco configurado?

Antes de atualizar, faça backup e confira o esquema e sua conta administrativa. Não rode os arquivos de criação de tabelas por cima de um banco existente sem revisar o que eles fazem.

As atualizações de segurança estão em `security_hardening.sql`, `authorization_hardening.sql` e `residual_hardening.sql`. O módulo operacional também precisa estar instalado, seguindo a ordem acima.

Depois da atualização, entre novamente, revise as permissões dos usuários e confirme as atribuições antigas dos entregadores. Teste tanto as ações permitidas quanto as que devem ser bloqueadas.

Meu ambiente pessoal não precisa receber essas mudanças para o projeto existir como laboratório ou portfólio. Quem montar uma instalação aplica e confere os controles no próprio Supabase.

## Contas, logs e retenção

A função `admin-users` permite criar contas comuns e redefinir senhas depois de verificar o administrador e a sessão. As senhas devem ter de 12 a 128 caracteres; contas novas começam sem permissões concedidas.

As credenciais de serviço ficam só no ambiente das Edge Functions. O Supabase fornece `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` nesse ambiente. A chave de serviço nunca deve ir para o frontend.

Se quiser guardar uma cópia dos logs em outro serviço, configure no backend:

- `AUDIT_EXPORT_URL`: endereço HTTPS de um destino sob seu controle.
- `AUDIT_EXPORT_HMAC_KEY`: segredo com pelo menos 32 caracteres para autenticar os lotes enviados.

Sem esse destino, `audit-export` permite baixar um lote autenticado. A exportação é paginada: um lote não é um backup completo, e não há coleta contínua ou armazenamento imutável automático.

Na aba **Dados e segurança**, você pode salvar prazos de referência para retenção. **Isso não apaga dados nem agenda exclusão automática.** Os prazos ficam em branco até você definir sua política.

## Para se localizar no código

| Pasta | O que tem nela |
| --- | --- |
| `src/pages` | Telas |
| `src/components` | Componentes da interface |
| `src/services` | Acesso aos dados |
| `src/context` | Estado compartilhado, incluindo autenticação |
| `supabase` | Scripts SQL e funções de backend |
| `tests` | Testes automatizados |

O workflow `.github/workflows/security-checks.yml` fica na raiz do repositório, ao lado de `sistema-git` e `documentacao-sistema`. Ele roda testes, build, consulta de dependências e verificação de sintaxe das funções. Não faz deploy nem usa credenciais de produção.

Esta é a versão final do projeto, com testes de código concluídos e disponível para implantação no ambiente de cada empresa. Recursos como emissão fiscal, consulta de NF-e na SEFAZ, GPS e assinatura digital certificada não estão implementados. Os detalhes estão no [guia](guia-do-sistema.md), e os limites da revisão de segurança estão na [auditoria](auditoria.md).

O projeto usa a [licença MIT](../LICENSE), com copyright de miguelessa. Preserve o aviso de autoria e a licença ao redistribuir o código; as dependências mantêm suas próprias licenças.
