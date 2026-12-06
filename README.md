# protheus-queue-monitor

[![CI e GitHub Pages](https://github.com/JHMEURER/protheus-queue-monitor/actions/workflows/deploy.yml/badge.svg)](https://github.com/JHMEURER/protheus-queue-monitor/actions/workflows/deploy.yml)
![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![PO UI](https://img.shields.io/badge/PO_UI-22-0C9ABE)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-18_testes-6E9F18?logo=vitest&logoColor=white)

**Painel em Angular + PO UI para operar uma fila de integração com o TOTVS Protheus.** Mostra em tempo real o que está pendente, o que está rodando no ExecAuto, o que entrou no ERP e o que falhou. O operador abre o detalhe do item e reprocessa o que precisar.

### ▶ [Abrir a demonstração](https://jhmeurer.github.io/protheus-queue-monitor/)

> Não precisa instalar nada. Na demo, a fila e os workers rodam **dentro do navegador**, com as mesmas regras da API real. Clique em **Gerar 20 pedidos de teste** e acompanhe.

![Painel da fila](docs/painel.png)

É o front-end do [**protheus-queue-bridge**](https://github.com/JHMEURER/protheus-queue-bridge), uma API Node.js que recebe pedidos, guarda numa fila e grava no Protheus via `MsExecAuto` com idempotência e retentativa.

---

## O que dá para fazer

| Tela | Recursos |
|---|---|
| **Painel da fila** | Cards por status, gráfico de distribuição, taxa de sucesso, tabela com filtro e atualização automática a cada 2s. Itens em retentativa mostram o erro e a contagem regressiva (`Timeout no DBAccess · nova tentativa em 4s`) |
| **Detalhe do item** | Status, tentativas, número do pedido no ERP, mensagem de erro e o JSON recebido. Itens `Falhou` podem ser reprocessados |
| **Novo pedido** | Cabeçalho (SC5) e itens (SC6) com cadastro fictício. Depois de enviar, o botão **Reenviar com a mesma chave** simula um sistema que não recebeu a resposta e mandou de novo: a API devolve `HTTP 200` com o mesmo item, sem duplicar |

Clientes e produtos marcados como *bloqueado* geram erro de negócio de propósito, para mostrar a diferença entre os tipos de falha:

- **Erro técnico** (timeout, lock, AppServer fora) → volta para a fila com backoff exponencial;
- **Erro de negócio** (cadastro bloqueado) → vai direto para `Falhou`, sem retentativa.

## Arquitetura

```mermaid
flowchart LR
    T[Telas<br/>Painel · Novo pedido] --> C{{FilaApi<br/>classe abstrata}}
    C -->|modo api| H[FilaHttp<br/>HttpClient]
    C -->|modo simulado| S[FilaSimulada]
    H -->|proxy /v1| B[(protheus-queue-bridge<br/>Node + Postgres)]
    S --> M[SimuladorFila<br/>regras puras, sem Angular]
```

- **As telas dependem de um contrato (`FilaApi`), não de uma implementação.** O provider é escolhido pelo `environment`: a mesma tela fala com a API real ou com o simulador, sem nenhum `if` nos componentes.
- **`SimuladorFila` é TypeScript puro:** sem Angular, sem timers. Relógio e aleatoriedade são injetados, e quem chama `tick()` decide o ritmo. Por isso os testes de backoff e retentativa são determinísticos.
- **Componentes standalone, signals e rotas lazy** (Angular 22), componentes do **PO UI** (`po-page-default`, `po-table`, `po-chart`, `po-modal`, `po-select`...) e `withHashLocation` para rodar no GitHub Pages sem configurar servidor.

## Rodando

```bash
npm install
npm start               # modo simulado → http://localhost:4200
```

### Com a API real

Com o [protheus-queue-bridge](https://github.com/JHMEURER/protheus-queue-bridge) rodando (`docker compose up -d`):

```bash
npm run start:api       # mesma interface, dados do Postgres via proxy em /v1
```

## Testes

```bash
npm test
```

18 testes com **Vitest**: idempotência, conflito de chave, limite de workers, backoff com jitter, erro de negócio sem retentativa, esgotamento de tentativas, reprocessamento e a formatação das linhas da tabela. O [CI](.github/workflows/deploy.yml) roda os testes, gera o build e publica no GitHub Pages a cada push na `main`.

## Estrutura

```
src/app/
  core/
    fila-api.ts          contrato usado pelas telas
    fila-http.ts         implementação HTTP (API real)
    fila-simulada.ts     implementação no navegador (demo)
    simulador.ts         regras da fila, puras e testáveis
    apresentacao.ts      status → rótulo, cor, texto da situação
    cadastro.ts          clientes, produtos, condições e TES fictícios
  pages/
    painel/              cards, gráfico, tabela, detalhe e reprocessamento
    novo-pedido/         formulário SC5/SC6 e demonstração de idempotência
```

---

Feito por **João Henrique Meurer** · [LinkedIn](https://www.linkedin.com/in/joaomeurer)
