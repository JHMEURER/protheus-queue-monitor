import { PoChartSerie, PoTableColumnLabel, PoTagType } from '@po-ui/ng-components';
import { ItemFila, Metricas, StatusFila } from './fila.model';

export const ROTULO_STATUS: Record<StatusFila, string> = {
  PENDENTE: 'Pendente',
  PROCESSANDO: 'Processando',
  CONCLUIDO: 'Concluído',
  FALHOU: 'Falhou',
};

export const DESCRICAO_STATUS: Record<StatusFila, string> = {
  PENDENTE: 'aguardando um worker',
  PROCESSANDO: 'no ExecAuto agora',
  CONCLUIDO: 'gravados no Protheus',
  FALHOU: 'aguardando análise',
};

export const COR_STATUS: Record<StatusFila, string> = {
  PENDENTE: '#d8a100',
  PROCESSANDO: '#0079b8',
  CONCLUIDO: '#00875a',
  FALHOU: '#c9302c',
};

const TIPO_TAG: Record<StatusFila, PoTagType> = {
  PENDENTE: PoTagType.Warning,
  PROCESSANDO: PoTagType.Info,
  CONCLUIDO: PoTagType.Success,
  FALHOU: PoTagType.Danger,
};

export const LABELS_STATUS: PoTableColumnLabel[] = (Object.keys(ROTULO_STATUS) as StatusFila[]).map((s) => ({
  value: s,
  label: ROTULO_STATUS[s],
  type: TIPO_TAG[s],
}));

export function seriesDoGrafico(m: Metricas): PoChartSerie[] {
  return (Object.keys(ROTULO_STATUS) as StatusFila[])
    .filter((s) => m[s] > 0)
    .map((s) => ({ label: ROTULO_STATUS[s], data: m[s], color: COR_STATUS[s] }));
}

export interface LinhaFila {
  id: number;
  status: StatusFila;
  cliente: string;
  tentativas: string;
  numeroPedido: string;
  situacao: string;
  atualizadoEm: string;
  item: ItemFila;
}

/** Converte o item da API numa linha legível para a tabela. */
export function linhaDaTabela(item: ItemFila, agora: number = Date.now()): LinhaFila {
  return {
    id: item.id,
    status: item.status,
    cliente: item.payload ? `${item.payload.cliente}/${item.payload.loja}` : '—',
    tentativas: `${item.tentativas}/${item.maxTentativas}`,
    numeroPedido: item.resultado?.numeroPedido ?? '',
    situacao: situacao(item, agora),
    atualizadoEm: item.atualizadoEm,
    item,
  };
}

export function situacao(item: ItemFila, agora: number = Date.now()): string {
  switch (item.status) {
    case 'CONCLUIDO':
      return `Pedido ${item.resultado?.numeroPedido ?? ''} incluído`;
    case 'PROCESSANDO':
      return `Executando (tentativa ${item.tentativas})`;
    case 'FALHOU':
      return item.erro ?? 'Falhou';
    case 'PENDENTE': {
      if (!item.erro || !item.proximaTentativaEm) return 'Na fila';
      const seg = Math.max(0, Math.ceil((Date.parse(item.proximaTentativaEm) - agora) / 1000));
      return `${item.erro} · nova tentativa em ${seg}s`;
    }
  }
}

export function taxaDeSucesso(m: Metricas): number | null {
  const finalizados = m.CONCLUIDO + m.FALHOU;
  return finalizados === 0 ? null : Math.round((m.CONCLUIDO / finalizados) * 100);
}
