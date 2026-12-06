import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  PoButtonModule,
  PoChartModule,
  PoChartType,
  PoContainerModule,
  PoFieldModule,
  PoInfoModule,
  PoModalAction,
  PoModalComponent,
  PoModalModule,
  PoNotificationService,
  PoPageAction,
  PoPageModule,
  PoSelectOption,
  PoTableAction,
  PoTableColumn,
  PoTableModule,
  PoTagModule,
  PoWidgetModule,
} from '@po-ui/ng-components';
import { forkJoin, interval, startWith, filter, switchMap } from 'rxjs';

import {
  COR_STATUS,
  DESCRICAO_STATUS,
  LABELS_STATUS,
  LinhaFila,
  ROTULO_STATUS,
  linhaDaTabela,
  seriesDoGrafico,
  taxaDeSucesso,
} from '../../core/apresentacao';
import { pedidoAleatorio } from '../../core/cadastro';
import { FilaApi } from '../../core/fila-api';
import { ItemFila, Metricas, STATUS_FILA, StatusFila } from '../../core/fila.model';

const INTERVALO_MS = 2000;

@Component({
  selector: 'app-painel',
  imports: [
    DatePipe,
    FormsModule,
    PoPageModule,
    PoWidgetModule,
    PoChartModule,
    PoContainerModule,
    PoTableModule,
    PoFieldModule,
    PoModalModule,
    PoInfoModule,
    PoTagModule,
    PoButtonModule,
  ],
  templateUrl: './painel.html',
  styleUrl: './painel.css',
})
export class Painel {
  private readonly api = inject(FilaApi);
  private readonly notificacao = inject(PoNotificationService);
  private readonly router = inject(Router);

  readonly modal = viewChild.required<PoModalComponent>('detalhe');

  readonly modo = this.api.modo;
  readonly status = STATUS_FILA;
  readonly rotulo = ROTULO_STATUS;
  readonly descricao = DESCRICAO_STATUS;
  readonly cor = COR_STATUS;
  readonly tipoGrafico = PoChartType.Donut;

  readonly metricas = signal<Metricas>({ PENDENTE: 0, PROCESSANDO: 0, CONCLUIDO: 0, FALHOU: 0 });
  readonly linhas = signal<LinhaFila[]>([]);
  readonly carregando = signal(true);
  readonly selecionado = signal<ItemFila | null>(null);

  filtroStatus: StatusFila | 'TODOS' = 'TODOS';
  autoAtualizar = true;

  readonly total = computed(() => Object.values(this.metricas()).reduce((a, b) => a + b, 0));
  readonly series = computed(() => seriesDoGrafico(this.metricas()));
  readonly sucesso = computed(() => taxaDeSucesso(this.metricas()));
  readonly aguardandoRetentativa = computed(
    () => this.linhas().filter((l) => l.status === 'PENDENTE' && l.item.erro).length,
  );

  readonly opcoesFiltro: PoSelectOption[] = [
    { label: 'Todos os status', value: 'TODOS' },
    ...STATUS_FILA.map((s) => ({ label: ROTULO_STATUS[s], value: s })),
  ];

  readonly acoesPagina: PoPageAction[] = [
    { label: 'Novo pedido', icon: 'an an-plus-circle', action: () => this.router.navigate(['/novo-pedido']) },
    { label: 'Gerar 20 pedidos de teste', icon: 'an an-lightning', action: () => this.gerarLote() },
    { label: 'Atualizar', icon: 'an an-arrows-clockwise', action: () => this.carregar() },
  ];

  readonly colunas: PoTableColumn[] = [
    { property: 'id', label: '#', width: '70px' },
    { property: 'status', label: 'Status', type: 'label', labels: LABELS_STATUS, width: '130px' },
    { property: 'cliente', label: 'Cliente', width: '120px' },
    { property: 'tentativas', label: 'Tentativas', width: '110px' },
    { property: 'numeroPedido', label: 'Pedido ERP', width: '130px' },
    { property: 'situacao', label: 'Situação' },
    { property: 'atualizadoEm', label: 'Atualizado', type: 'dateTime', format: 'HH:mm:ss', width: '130px' },
  ];

  readonly acoesTabela: PoTableAction[] = [
    { label: 'Detalhes', icon: 'an an-eye', action: (l: LinhaFila) => this.abrir(l.item) },
    {
      label: 'Reprocessar',
      icon: 'an an-arrow-counter-clockwise',
      action: (l: LinhaFila) => this.reprocessar(l.item.id),
      visible: (l: LinhaFila) => l.status === 'FALHOU',
    },
  ];

  readonly acaoFechar: PoModalAction = { label: 'Fechar', action: () => this.modal().close() };

  readonly acaoPrimariaModal = computed<PoModalAction>(() => {
    const item = this.selecionado();
    return item?.status === 'FALHOU'
      ? { label: 'Reprocessar', action: () => this.reprocessar(item.id, true) }
      : this.acaoFechar;
  });

  constructor() {
    interval(INTERVALO_MS)
      .pipe(
        startWith(0),
        filter(() => this.autoAtualizar),
        switchMap(() => this.buscarTudo()),
        takeUntilDestroyed(),
      )
      .subscribe({ next: (r) => this.aplicar(r), error: (e: Error) => this.falhaCarga(e) });
  }

  carregar(): void {
    this.carregando.set(true);
    this.buscarTudo().subscribe({ next: (r) => this.aplicar(r), error: (e: Error) => this.falhaCarga(e) });
  }

  alternarAtualizacao(): void {
    this.autoAtualizar = !this.autoAtualizar;
    if (this.autoAtualizar) this.carregar();
  }

  mudarFiltro(valor: StatusFila | 'TODOS'): void {
    this.filtroStatus = valor;
    this.carregar();
  }

  abrir(item: ItemFila): void {
    this.selecionado.set(item);
    this.modal().open();
  }

  reprocessar(id: number, fecharModal = false): void {
    this.api.reprocessar(id).subscribe({
      next: () => {
        this.notificacao.success(`Item #${id} voltou para a fila.`);
        if (fecharModal) this.modal().close();
        this.carregar();
      },
      error: (e: Error) => this.notificacao.error(e.message),
    });
  }

  gerarLote(): void {
    const envios = Array.from({ length: 20 }, () => this.api.enviarPedido(pedidoAleatorio(), crypto.randomUUID()));
    forkJoin(envios).subscribe({
      next: (r) => {
        this.notificacao.success(`${r.length} pedidos enviados. Acompanhe a fila andando.`);
        this.carregar();
      },
      error: (e: Error) => this.notificacao.error(e.message),
    });
  }

  json(valor: unknown): string {
    return JSON.stringify(valor, null, 2);
  }

  private buscarTudo() {
    return forkJoin({
      metricas: this.api.metricas(),
      itens: this.api.listar({ status: this.filtroStatus === 'TODOS' ? undefined : this.filtroStatus, limite: 100 }),
    });
  }

  private aplicar(r: { metricas: Metricas; itens: ItemFila[] }): void {
    const agora = Date.now();
    this.metricas.set(r.metricas);
    this.linhas.set(r.itens.map((i) => linhaDaTabela(i, agora)));
    this.carregando.set(false);
  }

  private falhaCarga(e: Error): void {
    this.carregando.set(false);
    this.autoAtualizar = false;
    this.notificacao.error(`${e.message} Atualização automática pausada.`);
  }
}
