import { DestroyRef, Injectable, inject } from '@angular/core';
import { Observable, defer, delay, of } from 'rxjs';
import { pedidoAleatorio } from './cadastro';
import { FilaApi } from './fila-api';
import { ItemFila, Metricas, PedidoVenda, RespostaEnvio, StatusFila } from './fila.model';
import { SimuladorFila } from './simulador';

const LATENCIA_MS = 120;

/** Fila rodando no navegador, para a demo funcionar sem backend. */
@Injectable()
export class FilaSimulada extends FilaApi {
  readonly modo = 'simulado' as const;

  private readonly simulador = new SimuladorFila({
    taxaFalhaTecnica: 0.25,
    maxTentativas: 5,
    backoffBaseMs: 2000,
    workers: 4,
    duracaoMs: [600, 1800],
  });

  constructor() {
    super();
    // Alguns pedidos já chegando quando a página abre.
    for (let i = 0; i < 12; i++) this.simulador.enfileirar(pedidoAleatorio(), crypto.randomUUID());
    const timer = setInterval(() => this.simulador.tick(), 250);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  metricas(): Observable<Metricas> {
    return this.responder(() => this.simulador.metricas());
  }

  listar(filtro: { status?: StatusFila; limite?: number }): Observable<ItemFila[]> {
    return this.responder(() => this.simulador.listar(filtro));
  }

  buscar(id: number): Observable<ItemFila> {
    return this.responder(() => this.simulador.buscar(id));
  }

  reprocessar(id: number): Observable<ItemFila> {
    return this.responder(() => this.simulador.reprocessar(id));
  }

  enviarPedido(pedido: PedidoVenda, chave: string): Observable<RespostaEnvio> {
    return this.responder(() => this.simulador.enfileirar(pedido, chave));
  }

  /** Simula a ida e volta da rede, inclusive os erros (viram erro do Observable). */
  private responder<T>(fn: () => T): Observable<T> {
    return defer(() => of(fn())).pipe(delay(LATENCIA_MS));
  }
}
