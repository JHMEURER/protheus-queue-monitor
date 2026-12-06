import { linhaDaTabela, seriesDoGrafico, situacao, taxaDeSucesso } from './apresentacao';
import { ItemFila } from './fila.model';

const base: ItemFila = {
  id: 7,
  tipo: 'PEDIDO_VENDA',
  status: 'PENDENTE',
  tentativas: 0,
  maxTentativas: 5,
  proximaTentativaEm: null,
  resultado: null,
  erro: null,
  criadoEm: '2026-12-05T10:00:00.000Z',
  atualizadoEm: '2026-12-05T10:00:00.000Z',
};

describe('apresentação', () => {
  it('descreve cada situação', () => {
    expect(situacao(base)).toBe('Na fila');
    expect(situacao({ ...base, status: 'PROCESSANDO', tentativas: 2 })).toBe('Executando (tentativa 2)');
    expect(situacao({ ...base, status: 'CONCLUIDO', resultado: { numeroPedido: '000007' } })).toBe('Pedido 000007 incluído');
    expect(situacao({ ...base, status: 'FALHOU', erro: 'Cliente bloqueado' })).toBe('Cliente bloqueado');
  });

  it('mostra a contagem regressiva da próxima tentativa', () => {
    const agora = Date.parse('2026-12-05T10:00:00.000Z');
    const item = { ...base, erro: 'Timeout', proximaTentativaEm: '2026-12-05T10:00:04.200Z' };
    expect(situacao(item, agora)).toBe('Timeout · nova tentativa em 5s');
  });

  it('monta a linha da tabela, com cliente vindo do payload quando existe', () => {
    const semPayload = linhaDaTabela({ ...base, tentativas: 1 });
    expect(semPayload.cliente).toBe('—');
    expect(semPayload.tentativas).toBe('1/5');

    const comPayload = linhaDaTabela({
      ...base,
      payload: { cliente: '000001', loja: '01', condicaoPagamento: '001', itens: [] },
    });
    expect(comPayload.cliente).toBe('000001/01');
  });

  it('gráfico ignora status zerados', () => {
    const series = seriesDoGrafico({ PENDENTE: 2, PROCESSANDO: 0, CONCLUIDO: 5, FALHOU: 0 });
    expect(series.map((s) => s.label)).toEqual(['Pendente', 'Concluído']);
  });

  it('taxa de sucesso considera só os finalizados', () => {
    expect(taxaDeSucesso({ PENDENTE: 10, PROCESSANDO: 2, CONCLUIDO: 0, FALHOU: 0 })).toBeNull();
    expect(taxaDeSucesso({ PENDENTE: 0, PROCESSANDO: 0, CONCLUIDO: 9, FALHOU: 1 })).toBe(90);
  });
});
