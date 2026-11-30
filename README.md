# Gestão de Frota — meu laboratório de cibersegurança

Criei esse sistema para estudar cibersegurança, aprender a lidar com dados na prática e compartilhar o que fui aprendendo. Ele tem cadastro de carros, clientes, serviços e entregas, mas o foco do projeto está nas auditorias: entender onde o código pode falhar, corrigir os problemas e testar se as proteções funcionam.

Usei **React, Vite e Supabase**. Com login, perfis diferentes, fotos, assinaturas e dados de clientes, dá para explorar bastante coisa de segurança em uma aplicação só.

**Versão final do projeto, com os testes de código concluídos.** Antes de usar em uma empresa, leia o [aviso de uso](sistema-git/AVISO-DE-USO.md): ainda é preciso revisar os pontos identificados, configurar o ambiente e validar a implantação.

## O que trabalhei no projeto

- Quem pode acessar ou alterar cada informação.
- Como o login, as sessões e as permissões se comportam.
- Como proteger arquivos e evitar alterações indevidas nos registros.
- Como registrar as ações do sistema e cuidar das exportações.
- Como corrigir falhas e criar testes para acompanhar essas mudanças.

Os testes desta versão foram concluídos. Reuni os problemas encontrados, as correções e os resultados na [auditoria](documentacao-sistema/auditoria.md), junto das configurações que cada empresa precisa fazer no próprio ambiente.

As correções estão no código disponível aqui. Se você quer acompanhar o lado de cybersecurity do projeto, a auditoria e os testes são um bom ponto de partida.

## Quer rodar ou implantar na sua empresa?

Você vai precisar de **Node.js 22.18 ou superior** e de **um projeto Supabase seu**.

> [!IMPORTANT]
> Cada pessoa configura o próprio Supabase: banco, scripts SQL, Edge Functions e `.env`. Meu ambiente pessoal não é compartilhado e não há contas prontas para entrar. Só baixar o site não configura o backend nem aplica as proteções no banco.

O passo a passo está no [guia de instalação](documentacao-sistema/README.md). Depois de configurar tudo, dentro de `sistema-git`:

```sh
npm ci --ignore-scripts
npm run dev
```

Para conferir os testes e gerar o build:

```sh
npm test
npm run build
```

## Onde está cada coisa

- [sistema-git/](sistema-git/): código, configuração de exemplo, scripts SQL e testes.
- [documentacao-sistema/](documentacao-sistema/): os textos sobre o projeto, separados do código.
- [Guia do sistema](documentacao-sistema/guia-do-sistema.md): funcionalidades, perfis e como as partes funcionam.
- [Auditoria](documentacao-sistema/auditoria.md): falhas encontradas, correções, evidências e pontos que ainda precisam de atenção.

## Sobre o projeto

Esta é a versão final do projeto, com as correções aplicadas e os testes de código concluídos. Ele nasceu como meu laboratório de cibersegurança e também está disponível para implantação em empresas, com o escopo descrito no guia.

Antes de colocar em uso com dados reais, faça uma nova revisão do código, resolva os pontos de configuração registrados no aviso e teste a instalação completa. A empresa precisa configurar seu próprio Supabase, aplicar os scripts e as funções e preparar a hospedagem de produção.

## Licença e autoria

Projeto de [miguelessa](https://github.com/miguelessa), distribuído sob a [licença MIT](LICENSE). Você pode usar, modificar e redistribuir, inclusive comercialmente, mantendo o aviso de copyright e a licença. As dependências continuam com suas próprias licenças.
