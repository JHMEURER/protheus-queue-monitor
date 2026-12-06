import { PedidoVenda } from './fila.model';

/**
 * Cadastro fictício, igual ao do worker simulado do protheus-queue-bridge.
 * Os registros bloqueados existem de propósito: geram erro de negócio.
 */
export const CLIENTES = [
  { codigo: '000001', loja: '01', nome: 'Comercial Alfa', bloqueado: false },
  { codigo: '000002', loja: '01', nome: 'Distribuidora Beta', bloqueado: false },
  { codigo: '000003', loja: '01', nome: 'Gama Materiais', bloqueado: true },
];

export const PRODUTOS = [
  { codigo: 'PA0001', descricao: 'Produto acabado 1', preco: 19.9, bloqueado: false },
  { codigo: 'PA0002', descricao: 'Produto acabado 2', preco: 42.5, bloqueado: false },
  { codigo: 'PA0003', descricao: 'Produto acabado 3', preco: 7.35, bloqueado: false },
  { codigo: 'MP0099', descricao: 'Matéria-prima descontinuada', preco: 3.1, bloqueado: true },
];

export const CONDICOES = [
  { codigo: '001', descricao: 'À vista' },
  { codigo: '002', descricao: '30 dias' },
  { codigo: '003', descricao: '30/60/90' },
];

export const TES = [
  { codigo: '501', descricao: 'Venda de produção' },
  { codigo: '502', descricao: 'Venda de mercadoria' },
];

/**
 * Pedido variado para o botão "gerar lote".
 * Cerca de 15% vêm com cliente ou produto bloqueado, para aparecer erro de negócio.
 */
export function pedidoAleatorio(rand: () => number = Math.random): PedidoVenda {
  const escolher = <T>(lista: T[]) => lista[Math.floor(rand() * lista.length)]!;
  const clientesOk = CLIENTES.filter((c) => !c.bloqueado);
  const produtosOk = PRODUTOS.filter((p) => !p.bloqueado);

  const sorteio = rand();
  const cliente = sorteio < 0.08 ? CLIENTES.find((c) => c.bloqueado)! : escolher(clientesOk);
  const produtoRuim = sorteio >= 0.08 && sorteio < 0.15;

  const qtdItens = 1 + Math.floor(rand() * 3);
  return {
    cliente: cliente.codigo,
    loja: cliente.loja,
    condicaoPagamento: escolher(CONDICOES).codigo,
    itens: Array.from({ length: qtdItens }, (_, i) => {
      const p = produtoRuim && i === qtdItens - 1 ? PRODUTOS.find((x) => x.bloqueado)! : escolher(produtosOk);
      return { produto: p.codigo, quantidade: 1 + Math.floor(rand() * 10), precoUnitario: p.preco, tes: escolher(TES).codigo };
    }),
  };
}
