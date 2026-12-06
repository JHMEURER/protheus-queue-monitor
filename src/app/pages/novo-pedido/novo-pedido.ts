import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoContainerModule,
  PoFieldModule,
  PoInfoModule,
  PoNotificationService,
  PoPageModule,
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
} from '@po-ui/ng-components';

import { CLIENTES, CONDICOES, PRODUTOS, TES } from '../../core/cadastro';
import { FilaApi } from '../../core/fila-api';
import { ItemPedido, PedidoVenda, RespostaEnvio } from '../../core/fila.model';

interface Envio {
  chave: string;
  pedido: PedidoVenda;
  respostas: { http: number; resposta: RespostaEnvio }[];
}

@Component({
  selector: 'app-novo-pedido',
  imports: [FormsModule, PoPageModule, PoContainerModule, PoFieldModule, PoTableModule, PoButtonModule, PoInfoModule],
  templateUrl: './novo-pedido.html',
  styleUrl: './novo-pedido.css',
})
export class NovoPedido {
  private readonly api = inject(FilaApi);
  private readonly notificacao = inject(PoNotificationService);
  private readonly router = inject(Router);

  readonly opcoesCliente: PoSelectOption[] = CLIENTES.map((c) => ({
    value: `${c.codigo}/${c.loja}`,
    label: `${c.codigo}/${c.loja} · ${c.nome}${c.bloqueado ? ' (bloqueado)' : ''}`,
  }));
  readonly opcoesCondicao: PoSelectOption[] = CONDICOES.map((c) => ({ value: c.codigo, label: `${c.codigo} · ${c.descricao}` }));
  readonly opcoesProduto: PoSelectOption[] = PRODUTOS.map((p) => ({
    value: p.codigo,
    label: `${p.codigo} · ${p.descricao}${p.bloqueado ? ' (bloqueado)' : ''}`,
  }));
  readonly opcoesTes: PoSelectOption[] = TES.map((t) => ({ value: t.codigo, label: `${t.codigo} · ${t.descricao}` }));

  cliente = '000001/01';
  condicao = '001';
  produto = 'PA0001';
  quantidade = 1;
  preco = PRODUTOS[0]!.preco;
  tes = '501';

  readonly itens = signal<ItemPedido[]>([]);
  readonly enviando = signal(false);
  readonly envio = signal<Envio | null>(null);
  readonly totalPedido = computed(() =>
    this.itens().reduce((t, i) => t + i.quantidade * i.precoUnitario, 0).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }),
  );

  readonly colunasItens: PoTableColumn[] = [
    { property: 'produto', label: 'Produto' },
    { property: 'quantidade', label: 'Quantidade', type: 'number' },
    { property: 'precoUnitario', label: 'Preço unitário', type: 'currency', format: 'BRL' },
    { property: 'tes', label: 'TES' },
  ];

  readonly acoesItens: PoTableAction[] = [
    { label: 'Remover', icon: 'an an-trash', action: (i: ItemPedido) => this.itens.update((l) => l.filter((x) => x !== i)) },
  ];

  aoTrocarProduto(codigo: string): void {
    this.produto = codigo;
    this.preco = PRODUTOS.find((p) => p.codigo === codigo)?.preco ?? this.preco;
  }

  adicionarItem(): void {
    if (!this.produto || !(this.quantidade > 0) || !(this.preco > 0)) {
      this.notificacao.warning('Informe produto, quantidade e preço maiores que zero.');
      return;
    }
    this.itens.update((l) => [
      ...l,
      { produto: this.produto, quantidade: this.quantidade, precoUnitario: this.preco, tes: this.tes },
    ]);
    this.quantidade = 1;
  }

  enviar(): void {
    const [cliente, loja] = this.cliente.split('/');
    const pedido: PedidoVenda = {
      cliente: cliente!,
      loja: loja!,
      condicaoPagamento: this.condicao,
      itens: this.itens(),
    };
    this.disparar({ chave: crypto.randomUUID(), pedido, respostas: [] });
  }

  /** Mesmo pedido, mesma chave: a API devolve o item existente em vez de criar outro. */
  reenviar(): void {
    const atual = this.envio();
    if (atual) this.disparar(atual);
  }

  novo(): void {
    this.envio.set(null);
    this.itens.set([]);
  }

  irParaPainel(): void {
    this.router.navigate(['/']);
  }

  private disparar(envio: Envio): void {
    this.enviando.set(true);
    this.api.enviarPedido(envio.pedido, envio.chave).subscribe({
      next: (resposta) => {
        this.enviando.set(false);
        const http = resposta.novo ? 202 : 200;
        this.envio.set({ ...envio, respostas: [...envio.respostas, { http, resposta }] });
        if (resposta.novo) this.notificacao.success(`Pedido entrou na fila como item #${resposta.item.id}.`);
        else this.notificacao.information(`Mesma chave: devolvido o item #${resposta.item.id}, sem duplicar.`);
      },
      error: (e: Error) => {
        this.enviando.set(false);
        this.notificacao.error(e.message);
      },
    });
  }
}
