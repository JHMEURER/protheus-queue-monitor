export type StatusFila = 'PENDENTE' | 'PROCESSANDO' | 'CONCLUIDO' | 'FALHOU';

export const STATUS_FILA: readonly StatusFila[] = ['PENDENTE', 'PROCESSANDO', 'CONCLUIDO', 'FALHOU'];

export interface ItemPedido {
  produto: string;
  quantidade: number;
  precoUnitario: number;
  tes: string;
}

export interface PedidoVenda {
  cliente: string;
  loja: string;
  condicaoPagamento: string;
  itens: ItemPedido[];
}

/** Mesmo formato devolvido pela API do protheus-queue-bridge. */
export interface ItemFila {
  id: number;
  tipo: string;
  status: StatusFila;
  tentativas: number;
  maxTentativas: number;
  proximaTentativaEm: string | null;
  resultado: { numeroPedido?: string } | null;
  erro: string | null;
  criadoEm: string;
  atualizadoEm: string;
  /** Só o modo simulado devolve o pedido original. */
  payload?: PedidoVenda;
}

export type Metricas = Record<StatusFila, number>;

export interface RespostaEnvio {
  item: ItemFila;
  /** false = a chave já existia e a API devolveu o mesmo item (HTTP 200). */
  novo: boolean;
}

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}
