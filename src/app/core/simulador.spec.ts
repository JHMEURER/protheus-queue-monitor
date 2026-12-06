import { ErroApi, PedidoVenda } from './fila.model';
import { SimuladorFila, backoffMs, jsonCanonico } from './simulador';

const pedidoOk = (produto = 'PA0001', cliente = '000001'): PedidoVenda => ({
  cliente,
  loja: '01',
  condicaoPagamento: '001',
  itens: [{ produto, quantidade: 2, precoUnitario: 10, tes: '501' }],
});

/** Relógio e aleatoriedade controlados: o teste decide quando o tempo passa. */
function criar(opcoes: { taxaFalhaTecnica?: number; workers?: number; maxTentativas?: number; rand?: () => number } = {}) {
  let agora = 1_000_000;
  const sim = new SimuladorFila({
    taxaFalhaTecnica: opcoes.taxaFalhaTecnica ?? 0,
    maxTentativas: opcoes.maxTentativas ?? 3,
    backoffBaseMs: 1000,
    workers: opcoes.workers ?? 2,
    duracaoMs: [100, 100],
    rand: opcoes.rand ?? (() => 0.5),
    agora: () => agora,
  });
  const avancar = (ms: number) => {
    agora += ms;
    sim.tick();
  };
  return { sim, avancar };
}

describe('SimuladorFila', () => {
  it('mesma chave e mesmo pedido devolvem o mesmo item, sem duplicar', () => {
    const { sim } = criar();
    const a = sim.enfileirar(pedidoOk(), 'k1');
    const b = sim.enfileirar(pedidoOk(), 'k1');
    expect(a.novo).toBe(true);
    expect(b.novo).toBe(false);
    expect(b.item.id).toBe(a.item.id);
    expect(sim.metricas().PENDENTE).toBe(1);
  });

  it('mesma chave com outro pedido é conflito (409)', () => {
    const { sim } = criar();
    sim.enfileirar(pedidoOk(), 'k1');
    expect(() => sim.enfileirar(pedidoOk('PA0002'), 'k1')).toThrowError(ErroApi);
  });

  it('respeita o número de workers', () => {
    const { sim, avancar } = criar({ workers: 2 });
    for (let i = 0; i < 5; i++) sim.enfileirar(pedidoOk(), `k${i}`);
    avancar(0);
    expect(sim.metricas()).toEqual({ PENDENTE: 3, PROCESSANDO: 2, CONCLUIDO: 0, FALHOU: 0 });
  });

  it('conclui e devolve o número do pedido', () => {
    const { sim, avancar } = criar();
    const { item } = sim.enfileirar(pedidoOk(), 'k1');
    avancar(0);
    avancar(100);
    const atual = sim.buscar(item.id);
    expect(atual.status).toBe('CONCLUIDO');
    expect(atual.resultado?.numeroPedido).toBe('000001');
  });

  it('erro de negócio vai direto para FALHOU, sem retentativa', () => {
    const { sim, avancar } = criar();
    const { item } = sim.enfileirar(pedidoOk('MP0099'), 'k1');
    avancar(0);
    avancar(100);
    const atual = sim.buscar(item.id);
    expect(atual.status).toBe('FALHOU');
    expect(atual.tentativas).toBe(1);
    expect(atual.erro).toContain('MP0099 bloqueado');
  });

  it('erro técnico volta para a fila com backoff e só roda depois do prazo', () => {
    const { sim, avancar } = criar({ taxaFalhaTecnica: 1 });
    const { item } = sim.enfileirar(pedidoOk(), 'k1');
    avancar(0);
    avancar(100);

    const apos1 = sim.buscar(item.id);
    expect(apos1.status).toBe('PENDENTE');
    expect(apos1.erro).toBeTruthy();
    expect(apos1.proximaTentativaEm).not.toBeNull();

    avancar(100); // antes do backoff (1000ms * 75%) ninguém pega
    expect(sim.buscar(item.id).status).toBe('PENDENTE');

    avancar(1000);
    expect(sim.buscar(item.id).status).toBe('PROCESSANDO');
  });

  it('esgotadas as tentativas, o item vai para FALHOU', () => {
    const { sim, avancar } = criar({ taxaFalhaTecnica: 1, maxTentativas: 3 });
    const { item } = sim.enfileirar(pedidoOk(), 'k1');
    for (let i = 0; i < 20; i++) avancar(2000);
    const atual = sim.buscar(item.id);
    expect(atual.status).toBe('FALHOU');
    expect(atual.tentativas).toBe(3);
  });

  it('reprocessar devolve FALHOU para a fila e recusa outros status', () => {
    const { sim, avancar } = criar();
    const { item } = sim.enfileirar(pedidoOk('MP0099'), 'k1');
    avancar(0);
    avancar(100);
    const r = sim.reprocessar(item.id);
    expect(r.status).toBe('PENDENTE');
    expect(r.tentativas).toBe(0);
    expect(() => sim.reprocessar(item.id)).toThrowError(/Só itens FALHOU/);
    expect(() => sim.reprocessar(999)).toThrowError(/não encontrado/);
  });

  it('listar filtra por status e traz os mais recentes primeiro', () => {
    const { sim, avancar } = criar({ workers: 10 });
    sim.enfileirar(pedidoOk(), 'a');
    sim.enfileirar(pedidoOk('MP0099'), 'b');
    sim.enfileirar(pedidoOk(), 'c');
    avancar(0);
    avancar(100);
    expect(sim.listar().map((i) => i.id)).toEqual([3, 2, 1]);
    expect(sim.listar({ status: 'FALHOU' }).map((i) => i.id)).toEqual([2]);
  });

  it('devolve cópias: alterar o retorno não muda a fila', () => {
    const { sim } = criar();
    const { item } = sim.enfileirar(pedidoOk(), 'k1');
    item.status = 'CONCLUIDO';
    expect(sim.buscar(item.id).status).toBe('PENDENTE');
  });
});

describe('backoffMs', () => {
  it('dobra a cada tentativa, com jitter entre 50% e 100%', () => {
    expect(backoffMs(1, 1000, () => 0)).toBe(500);
    expect(backoffMs(1, 1000, () => 0.999999)).toBe(1000);
    expect(backoffMs(3, 1000, () => 0.999999)).toBe(4000);
  });
});

describe('jsonCanonico', () => {
  it('ignora a ordem das chaves', () => {
    expect(jsonCanonico({ b: 1, a: { d: 1, c: 2 } })).toBe(jsonCanonico({ a: { c: 2, d: 1 }, b: 1 }));
  });
});
