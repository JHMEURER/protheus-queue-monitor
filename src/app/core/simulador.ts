import { CLIENTES, PRODUTOS } from './cadastro';
import { ErroApi, ItemFila, Metricas, PedidoVenda, RespostaEnvio, StatusFila } from './fila.model';

export interface OpcoesSimulador {
  /** Chance (0 a 1) de uma execução terminar em erro técnico. */
  taxaFalhaTecnica: number;
  maxTentativas: number;
  backoffBaseMs: number;
  workers: number;
  /** Tempo de cada execução do "ExecAuto", em ms: [mínimo, máximo]. */
  duracaoMs: [number, number];
  rand?: () => number;
  agora?: () => number;
}

interface Registro {
  item: ItemFila;
  chave: string;
  assinatura: string;
  disponivelEm: number;
  terminaEm: number | null;
}

class ErroNegocio extends Error {}

/**
 * Reproduz, em memória, as regras da fila do protheus-queue-bridge:
 * idempotência, workers concorrentes, backoff exponencial com jitter,
 * erro de negócio sem retentativa e reprocessamento manual.
 *
 * Não depende de Angular nem de timers: quem chama `tick()` decide o ritmo.
 * Isso deixa a lógica 100% testável.
 */
export class SimuladorFila {
  private readonly registros = new Map<number, Registro>();
  private readonly porChave = new Map<string, number>();
  private proximoId = 1;
  private readonly rand: () => number;
  private readonly agora: () => number;

  constructor(private readonly opcoes: OpcoesSimulador) {
    this.rand = opcoes.rand ?? Math.random;
    this.agora = opcoes.agora ?? Date.now;
  }

  enfileirar(pedido: PedidoVenda, chave: string): RespostaEnvio {
    const assinatura = jsonCanonico(pedido);
    const existente = this.porChave.get(chave);
    if (existente !== undefined) {
      const r = this.registros.get(existente)!;
      if (r.assinatura !== assinatura) {
        throw new ErroApi(409, 'Chave de idempotência já usada com outro conteúdo');
      }
      return { item: copia(r.item), novo: false };
    }

    const agora = this.agora();
    const id = this.proximoId++;
    const item: ItemFila = {
      id,
      tipo: 'PEDIDO_VENDA',
      status: 'PENDENTE',
      tentativas: 0,
      maxTentativas: this.opcoes.maxTentativas,
      proximaTentativaEm: iso(agora),
      resultado: null,
      erro: null,
      criadoEm: iso(agora),
      atualizadoEm: iso(agora),
      payload: structuredClone(pedido),
    };
    this.registros.set(id, { item, chave, assinatura, disponivelEm: agora, terminaEm: null });
    this.porChave.set(chave, id);
    return { item: copia(item), novo: true };
  }

  /** Um ciclo dos workers: finaliza o que terminou e reserva o que está disponível. */
  tick(): void {
    const agora = this.agora();

    for (const r of this.registros.values()) {
      if (r.item.status === 'PROCESSANDO' && r.terminaEm !== null && r.terminaEm <= agora) {
        this.finalizar(r, agora);
      }
    }

    const ocupados = [...this.registros.values()].filter((r) => r.item.status === 'PROCESSANDO').length;
    const livres = this.opcoes.workers - ocupados;
    if (livres <= 0) return;

    const disponiveis = [...this.registros.values()]
      .filter((r) => r.item.status === 'PENDENTE' && r.disponivelEm <= agora)
      .sort((a, b) => a.disponivelEm - b.disponivelEm || a.item.id - b.item.id)
      .slice(0, livres);

    const [min, max] = this.opcoes.duracaoMs;
    for (const r of disponiveis) {
      r.item.status = 'PROCESSANDO';
      r.item.tentativas++;
      r.item.proximaTentativaEm = null;
      r.item.atualizadoEm = iso(agora);
      r.terminaEm = agora + min + Math.round(this.rand() * (max - min));
    }
  }

  private finalizar(r: Registro, agora: number): void {
    r.terminaEm = null;
    r.item.atualizadoEm = iso(agora);
    try {
      r.item.resultado = this.executarExecAuto(r.item);
      r.item.status = 'CONCLUIDO';
      r.item.erro = null;
    } catch (e) {
      const negocio = e instanceof ErroNegocio;
      r.item.erro = (e as Error).message;
      if (!negocio && r.item.tentativas < r.item.maxTentativas) {
        const atraso = backoffMs(r.item.tentativas, this.opcoes.backoffBaseMs, this.rand);
        r.item.status = 'PENDENTE';
        r.disponivelEm = agora + atraso;
        r.item.proximaTentativaEm = iso(r.disponivelEm);
      } else {
        r.item.status = 'FALHOU';
      }
    }
  }

  /** Faz o papel do MATA410 via MsExecAuto. */
  private executarExecAuto(item: ItemFila): { numeroPedido: string } {
    if (this.rand() < this.opcoes.taxaFalhaTecnica) {
      const falhas = ['Timeout na comunicação com o DBAccess', 'Registro em uso por outra estação (lock)', 'AppServer indisponível'];
      throw new Error(falhas[Math.floor(this.rand() * falhas.length)]);
    }
    const p = item.payload!;
    const cliente = CLIENTES.find((c) => c.codigo === p.cliente && c.loja === p.loja);
    if (!cliente) throw new ErroNegocio(`Cliente ${p.cliente}/${p.loja} não cadastrado (SA1)`);
    if (cliente.bloqueado) throw new ErroNegocio(`Cliente ${p.cliente}/${p.loja} bloqueado para uso`);
    p.itens.forEach((it, i) => {
      const produto = PRODUTOS.find((x) => x.codigo === it.produto);
      const linha = String(i + 1).padStart(2, '0');
      if (!produto) throw new ErroNegocio(`Item ${linha}: produto ${it.produto} não cadastrado (SB1)`);
      if (produto.bloqueado) throw new ErroNegocio(`Item ${linha}: produto ${it.produto} bloqueado para uso`);
    });
    return { numeroPedido: String(item.id).padStart(6, '0') };
  }

  reprocessar(id: number): ItemFila {
    const r = this.registros.get(id);
    if (!r) throw new ErroApi(404, 'Item não encontrado');
    if (r.item.status !== 'FALHOU') {
      throw new ErroApi(409, `Só itens FALHOU podem ser reprocessados (status atual: ${r.item.status})`);
    }
    const agora = this.agora();
    Object.assign(r.item, { status: 'PENDENTE', tentativas: 0, erro: null, proximaTentativaEm: iso(agora), atualizadoEm: iso(agora) });
    r.disponivelEm = agora;
    return copia(r.item);
  }

  buscar(id: number): ItemFila {
    const r = this.registros.get(id);
    if (!r) throw new ErroApi(404, 'Item não encontrado');
    return copia(r.item);
  }

  listar(filtro: { status?: StatusFila; limite?: number } = {}): ItemFila[] {
    return [...this.registros.values()]
      .map((r) => r.item)
      .filter((i) => !filtro.status || i.status === filtro.status)
      .sort((a, b) => b.id - a.id)
      .slice(0, filtro.limite ?? 100)
      .map(copia);
  }

  metricas(): Metricas {
    const m: Metricas = { PENDENTE: 0, PROCESSANDO: 0, CONCLUIDO: 0, FALHOU: 0 };
    for (const r of this.registros.values()) m[r.item.status]++;
    return m;
  }
}

/** Exponencial (base, 2x, 4x...) com jitter entre 50% e 100%, igual à API. */
export function backoffMs(tentativa: number, baseMs: number, rand: () => number = Math.random): number {
  const exponencial = baseMs * 2 ** Math.max(0, tentativa - 1);
  return Math.round(exponencial * (0.5 + rand() * 0.5));
}

export function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`;
  if (valor !== null && typeof valor === 'object') {
    const obj = valor as Record<string, unknown>;
    return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${jsonCanonico(obj[k])}`).join(',')}}`;
  }
  return JSON.stringify(valor);
}

const iso = (ms: number) => new Date(ms).toISOString();
const copia = (i: ItemFila): ItemFila => structuredClone(i);
