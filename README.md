# iShower — Painel administrativo

Frontend independente em **React 19, TypeScript e Vite**. Os arquivos da aplicação Flutter existente permanecem intactos.

**Situação da integração:** este checkout contém somente o aplicativo Flutter. Não existe API implementada para consultar ou alterar registros a partir do navegador. O painel executa e permite navegar pelas páginas e consultar a estrutura identificada, mas **o gerenciamento de registros reais depende do backend ausente**. Não há dados simulados, rotas presumidas nem gravação local apresentada como integração.

## Instalação e execução

Requisitos: Node.js **22.18 ou superior**; recomendado Node.js 24 LTS, com npm.

Na raiz do repositório:

```sh
cd admin-panel
npm ci
npm run dev
```

Abra **http://127.0.0.1:5173**. O Flutter não precisa estar em execução.

Para compilar e conferir o resultado de produção:

```sh
npm run build
npm run preview
```

O Vite gera os arquivos em `admin-panel/dist/`. Eles podem ser servidos na raiz de um site estático. A navegação usa fragmentos (`#/stations`, por exemplo), sem exigir redirecionamento de rotas no servidor. `preview` serve para conferir a compilação localmente.

## Páginas disponíveis

| Página      | Conteúdo e comportamento atual                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Visão geral | Acesso aos módulos e situação da integração. Valores operacionais aparecem como indisponíveis, nunca como zero ou números de demonstração. |
| Postos      | Estrutura da tabela, explicação da indisponibilidade e referência dos 12 campos de `Station`.                                              |
| Pedidos     | Estrutura da tabela, explicação da indisponibilidade e referência dos 8 campos de `OrderModel`, com navegação para postos.                 |
| Horários    | Consulta da estrutura dos horários vinculados a postos e pedidos. Não representa uma nova entidade de agendamento.                         |
| Integração  | Diagnóstico com fontes, matriz de operações e limitações de autenticação, autorização e persistência.                                      |

As tabelas indicam explicitamente que os registros não puderam ser consultados. Pesquisa fica desabilitada com justificativa. Não existem botões de cadastro, edição ou exclusão sem operações correspondentes no backend. Os modais são referências dos modelos, **não detalhes de registros reais nem formulários de edição**.

Os componentes compartilhados diferenciam carregamento, erro, resultado vazio e integração indisponível. No checkout atual, o serviço termina no estado de integração indisponível. Os estados de sucesso/falha de gravação e confirmações destrutivas não se aplicam: nenhuma operação de escrita está comprovada.

O layout possui navegação lateral no desktop, menu recolhível em tablet/celular, tabelas com rolagem dentro do próprio contêiner, foco visível, atalho para conteúdo, fechamento de diálogos por Escape e controle de foco no menu móvel. Não carrega fontes, imagens ou outros recursos externos.

## Estrutura

```text
admin-panel/
  docs/REPOSITORY_ANALYSIS.md  Análise e inventário fundamentados no código
  public/                    Ícone local do painel
  src/
    components/              Layout, ícones, estados visuais e modal de campos
    domain/catalog.ts        Metadados dos modelos e operações comprovadas
    hooks/useResource.ts     Ciclo de carregamento e proteção contra efeito obsoleto
    pages/                   Visão geral, entidades, horários e integração
    services/admin-service.ts Fronteira de acesso aos dados
    types/domain.ts          Tipos de domínio; não supõem contratos HTTP
    App.tsx                  Navegação por fragmentos e foco entre páginas
    main.tsx                 Inicialização React
    styles.css               Estilos e adaptações responsivas
  tests/
    contracts.test.ts        Comparação com as definições Dart e garantias do serviço
    e2e/admin.spec.ts        Navegação, layout, modais e ausência de API fictícia
```

Dependências de execução: somente `react` e `react-dom`. Os ícones são SVG locais e a navegação não depende de um roteador adicional. O lockfile permite instalação reproduzível.

## Verificação

```sh
npm run typecheck
npm run format:check
npm test
npm run build
```

Os cinco testes de contrato conferem os campos Dart, as chaves JSON efetivamente lidas pelo modelo, as operações indisponíveis, a ausência de chamadas HTTP e a cobertura da navegação. Eles leem os modelos originais em `../lib/`; não executam nem modificam o Flutter.

Os testes de interface usam **Google Chrome instalado**:

```sh
npm run test:e2e
```

Se Chrome não estiver instalado, instale-o ou ajuste `channel` em `playwright.config.ts` para um navegador disponível. Para usar o Chromium do Playwright, remova `channel: 'chrome'` e execute `npx playwright install chromium`.

A suíte executa cinco cenários em quatro tamanhos de tela: desktop (1440 px), tablet (834 px), celular (390 px) e tela compacta (320 px). Verifica navegação por teclado, foco, histórico, modais, ausência de transbordamento horizontal, diagnóstico de integração e ausência de chamadas para APIs. As capturas das cinco páginas ficam em `test-results/`, ignorado pelo Git. Os testes não interceptam endpoints nem simulam registros de domínio.

## O que falta para integrar registros reais

A [análise do repositório](docs/REPOSITORY_ANALYSIS.md) documenta as evidências. As pendências são:

1. Disponibilizar o código ou a documentação verificável da API real.
2. Identificar rotas, métodos, parâmetros, formatos de resposta e paginação suportados.
3. Identificar autenticação e regras de autorização administrativas existentes.
4. Identificar validações, restrições de persistência e operações de escrita efetivamente suportadas.
5. Implementar o adaptador em `src/services/admin-service.ts`, converter respostas para os tipos de domínio e atualizar as capacidades conforme as evidências.
6. Implementar listagens com registros, detalhes e formulários somente para as operações comprovadas, incluindo feedback e confirmação de exclusão quando houver suporte.

Não há variável de ambiente de API neste estado: uma URL isolada não define os contratos que faltam. Não é possível conectar o painel à memória do processo Flutter. Os valores de demonstração existentes no aplicativo não foram copiados para o painel.

Pessoas e clientes não foram adicionados porque não existem modelos, serviços ou contratos dessas entidades no código analisado. Não há autenticação administrativa inventada, geração de códigos de acesso, simulação de pagamento, alteração de status ou calendário de disponibilidade por data.
