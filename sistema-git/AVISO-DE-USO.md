# Antes de colocar o sistema em uso

Criei este projeto como laboratório de cibersegurança e parte do meu portfólio. Esta é a versão final do trabalho, com os testes de código registrados na auditoria concluídos. Isso não significa que qualquer instalação esteja automaticamente segura ou pronta para receber dados reais.

**Antes de subir o sistema e começar a usar em uma empresa, vale fazer uma nova revisão do código, resolver os pontos abaixo e conferir toda a configuração no ambiente de destino.** Os testes existentes cobrem cenários específicos; não certificam segurança, desempenho ou funcionamento de toda a infraestrutura.

## Pontos identificados na conferência mais recente

- **Tipo dos arquivos na hospedagem:** vercel.json define Content-Type como text/html para todas as rotas. Essa configuração precisa ser ajustada e verificada para que JavaScript, CSS e outros arquivos sejam entregues com seus tipos corretos, incluindo o comportamento com nosniff.
- **Política de segurança e fotos:** confira a CSP do index.html junto dos headers da hospedagem. A interface usa URLs de Blob nas fotos, mas img-src não declara blob: explicitamente; valide a compatibilidade no navegador e ajuste a política conforme o fluxo necessário. A diretiva frame-ancestors está em meta, onde não é aplicada; configure-a como header HTTP se for utilizá-la.

Esses pontos foram identificados por leitura da configuração. Não foram corrigidos nesta atualização de documentação nem reproduzidos em uma hospedagem de produção. Este aviso não substitui a correção.

## O que conferir antes de usar dados reais

1. Revise novamente o código e as dependências, de preferência com outra pessoa, e trate os problemas encontrados.
2. Crie o Supabase da própria instalação. Aplique os scripts SQL na ordem documentada e implante as Edge Functions com verificação JWT habilitada.
3. Configure autenticação, perfis, permissões, RLS e Storage privado. Use somente a URL e a chave pública no frontend; a chave de serviço fica no servidor.
4. Teste a instalação completa com cada perfil, incluindo acessos que devem ser negados, inatividade, revogação, redefinição de senha, fotos, downloads e conclusão de entregas.
5. Prepare a hospedagem de produção e confira HTTPS, headers, tipos de arquivos e carregamento do build. npm run dev serve para desenvolvimento local.
6. Teste backup e restauração. Defina quem acessa os logs, onde eles serão guardados e os prazos de retenção dos dados. Os campos de retenção do sistema não executam exclusão automática.
7. Confira a auditoria e registre o resultado da validação no ambiente da empresa antes de iniciar a operação.

O Supabase pessoal do autor não é fornecido como backend. O scan solicitado ao Daybreak não foi executado por falta de acesso; não atribua a esse serviço uma validação que não ocorreu.

## Autoria e licença

Projeto de miguelessa: https://github.com/miguelessa/sistema-carros

O código é distribuído sob a licença MIT, disponível em LICENSE. Ela permite uso comercial, alterações e redistribuição, preservando o aviso de copyright e a licença. Não exige crédito visível na interface nem pagamento ao autor. As dependências mantêm suas próprias licenças.

O software é fornecido no estado em que se encontra, conforme o texto da licença. A MIT não é uma certificação de segurança ou garantia de adequação ao ambiente de uma empresa.
