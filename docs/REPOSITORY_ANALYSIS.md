# Análise do repositório antes da implementação

Referência do código analisado: commit `f3a024f` (`quadro de horarios`). A análise abrangeu os arquivos versionados, os modelos e serviços em `lib/`, todas as telas de domínio, o teste Flutter, `README.md`, `pubspec.yaml` e configurações das plataformas.

## Estrutura e arquitetura encontradas

O repositório é um aplicativo Flutter/Dart, inicializado por [`lib/main.dart`](../../lib/main.dart). Os diretórios Android, iOS, Linux, macOS, Windows e web são as plataformas desse aplicativo, não servidores de API.

Não foram encontrados backend, controllers HTTP, rotas de domínio, migrations, schemas de banco, tabelas, repositórios persistentes, autenticação ou autorização. A dependência Dart `http` está declarada no `pubspec.yaml`, mas nenhum serviço de domínio faz requisições HTTP.

[`README.md`](../../README.md) é a documentação padrão do Flutter e não fornece contratos de backend. [`test/widget_test.dart`](../../test/widget_test.dart) cobre carregamento, abas, troca de tema e textos das telas. Não documenta contratos HTTP ou persistência.

## Entidades de domínio

### Posto — `Station`

Fonte: [`station_model.dart`](../../lib/features/stations/models/station_model.dart).

| Campo Dart           | Tipo           | Chave lida por `fromJson` | Comportamento comprovado                                    |
| -------------------- | -------------- | ------------------------- | ----------------------------------------------------------- |
| `id`                 | `String`       | `id`                      | Obrigatório no construtor. O parser usa `toString()`.       |
| `name`               | `String`       | `name`                    | Obrigatório no construtor.                                  |
| `address`            | `String`       | `address`                 | Obrigatório; texto livre.                                   |
| `distance`           | `double`       | `distance`                | Obrigatório; convertido com `toDouble()`, exibido em km.    |
| `price`              | `double`       | `price`                   | Obrigatório; convertido com `toDouble()`, exibido em reais. |
| `isAvailable`        | `bool`         | `is_available`            | Obrigatório; disponibilidade booleana.                      |
| `lat`                | `double`       | `lat`                     | Obrigatório; coordenada utilizada no mapa.                  |
| `lng`                | `double`       | `lng`                     | Obrigatório; coordenada utilizada no mapa.                  |
| `operatingHours`     | `String`       | `operating_hours`         | Padrão `24 Horas` no construtor e no parser.                |
| `maxShowerMinutes`   | `int`          | `max_shower_minutes`      | Padrão `25` no construtor e no parser.                      |
| `cleaningDuration`   | `String`       | `cleaning_duration`       | Padrão `25 - 40 min`; não é uma duração numérica.           |
| `availableTimeSlots` | `List<String>` | `time_slots`              | Padrão com horários de 06:00 a 22:00, de hora em hora.      |

O modelo não define comprimentos máximos, unicidade, validação de coordenadas ou valores positivos. `required` no construtor Dart não comprova uma restrição de banco. O método `fromJson` não demonstra a existência de uma rota, de uma resposta de listagem ou de um contrato de escrita. Também não há `toJson`.

Fonte de dados: [`api_service.dart`](../../lib/features/stations/services/api_service.dart), linhas 3–61. `baseUrl` contém `https://sua-api.com/api`, sem uso em requisições. `fetchAvailableStations()` faz uma espera de 300 ms e retorna três objetos de demonstração escritos no código. Isso não comprova dados operacionais, persistência ou filtro remoto de disponibilidade; a própria lista inclui um posto indisponível.

Operações locais: leitura da lista de exemplos no aplicativo. Não há cadastro, edição, exclusão ou endpoint de detalhes.

### Pedido — `OrderModel`

Fonte: [`order_model.dart`](../../lib/features/orders/models/order_model.dart).

| Campo Dart      | Tipo        | Comportamento comprovado                                                 |
| --------------- | ----------- | ------------------------------------------------------------------------ |
| `id`            | `String`    | Obrigatório no construtor.                                               |
| `station`       | `Station`   | Objeto do posto obrigatório, incorporado ao pedido.                      |
| `qrCodeData`    | `String`    | Obrigatório; texto renderizado como QR Code no aplicativo.               |
| `textCode`      | `String`    | Obrigatório; código textual de acesso.                                   |
| `date`          | `DateTime`  | Data do pedido, obrigatória.                                             |
| `status`        | `String`    | Texto livre; padrão `ativo`. Não existe enum.                            |
| `scheduledTime` | `String?`   | Anulável; padrão `Entrada Imediata`. Pode receber rótulo de agendamento. |
| `scheduledDate` | `DateTime?` | Data anulável, não preenchida pelo checkout atual.                       |

Não existem `fromJson`, `toJson`, chaves JSON de pedidos ou formato de transporte de datas. Os tipos TypeScript do painel representam o domínio; `DateTime` é representado por `Date`. Isso não presume serialização ISO ou chaves snake_case.

Fonte de dados: [`order_service.dart`](../../lib/features/orders/services/order_service.dart), linhas 4–42. É um singleton Dart com uma lista em memória. O construtor insere um pedido de demonstração. `orders` devolve uma lista não modificável e `addOrder()` insere um pedido no início. Não há banco, arquivo, storage web ou HTTP.

Fonte de criação: [`checkout_view.dart`](../../lib/features/orders/views/checkout_view.dart), linhas 34–61. O checkout usa horário local para o identificador, gera um código aleatório de seis dígitos, atribui `Station`, data e texto de horário e chama `addOrder()`. Esse fluxo só modifica a memória do aplicativo. Não existe pagamento integrado, confirmação de disponibilidade no servidor ou validação remota do código.

Operações locais: leitura e adição em memória, dentro do Flutter. Nenhuma delas é acessível a um frontend React independente. Não há edição, exclusão, cancelamento, atualização de status ou endpoint de detalhes.

## Relacionamentos e informações vinculadas

```text
OrderModel
  └── station: Station (obrigatório, objeto completo)
        ├── operatingHours: string
        ├── maxShowerMinutes: integer
        ├── cleaningDuration: string
        └── availableTimeSlots: string[]

OrderModel
  ├── scheduledTime: string | null
  └── scheduledDate: DateTime | null
```

Cada pedido possui um posto no modelo em memória. Não há chave estrangeira de banco, `station_id` em HTTP ou contrato de relacionamento inverso. A interface permite navegar da referência de campos de pedido para a página de postos e da página de postos para horários.

[`schedules_view.dart`](../../lib/features/schedules/views/schedules_view.dart) utiliza a lista local de postos e seus `availableTimeSlots`. A lista de dias é fixa na própria tela; não é um calendário de disponibilidade real. A tela encaminha um texto de horário para o checkout. **Não existe entidade independente de agendamento**, nem operação de manutenção de agenda.

O mapa usa coordenadas de `Station` e tiles públicos do OpenStreetMap. Os tiles não são uma API administrativa do domínio. O QR Code é uma representação de um campo do pedido, não outra entidade. Cores como `statusCleaning` no tema não comprovam um status de domínio: postos têm apenas `isAvailable`, e pedidos têm texto livre em `status`.

Não foram identificadas entidades de pessoas, clientes, usuários, administradores, pagamentos ou chuveiros individuais. Menções na interface, estilos e nomes de telas não foram tratados como tabelas ou modelos novos.

## Matriz de operações acessíveis pelo painel

| Entidade   | Listar via API | Detalhar via API | Cadastrar via API | Editar via API | Excluir via API |
| ---------- | -------------- | ---------------- | ----------------- | -------------- | --------------- |
| Station    | Não disponível | Não disponível   | Não disponível    | Não disponível | Não disponível  |
| OrderModel | Não disponível | Não disponível   | Não disponível    | Não disponível | Não disponível  |

Não existem contratos verificáveis para pesquisa remota, filtros, paginação, totalizadores ou indicadores. Consequentemente, o painel não envia parâmetros de consulta inventados, não apresenta totais iguais a zero e não reutiliza os exemplos locais como registros reais.

## Autenticação e autorização

[`main.dart`](../../lib/main.dart) abre diretamente `HomeView`. Não há login, sessão, token, interceptor de autorização, papéis administrativos ou verificação de permissões. Não existe mecanismo comprovado a reutilizar. O painel não introduz autenticação local ou assume níveis de acesso.

## Decisões da implementação

- Criar somente `admin-panel/`, mantendo o projeto Flutter sem alterações.
- Usar React, TypeScript e componentes locais, com fontes do sistema e sem recursos visuais remotos.
- Incluir na navegação postos e pedidos, os dois modelos existentes. Horários é uma página de informações relacionadas; Integração documenta a limitação real.
- Representar ausência de integração como estado próprio (`unavailable`), separado de carregamento, erro e coleção vazia.
- Não fazer requisições ao placeholder nem presumir rotas como `/stations`, `/orders` ou `/login`.
- Não copiar registros de demonstração, usar localStorage para CRUD, gerar novos códigos de acesso ou alegar sincronização com a memória do Flutter.
- Não implementar formulários ou ações de mutação sem contrato de backend. Os campos são apresentados em modais de referência com tipos e origem.
- Preservar as chaves JSON de postos apenas como metadados comprovados de leitura; não inventar JSON para pedidos.
- Mostrar indicadores operacionais como indisponíveis e fornecer documentação das pendências.

## Dependência para concluir o gerenciamento integrado

A entrega de listagem com registros reais, detalhes e CRUD está impedida pela ausência de backend e contratos HTTP. É necessário obter o repositório ou os contratos verificáveis da API antes de implementar o adaptador e habilitar operações. Uma URL de base, sozinha, não resolve a falta de rotas, autenticação, permissões, regras de validação e formatos de resposta.
