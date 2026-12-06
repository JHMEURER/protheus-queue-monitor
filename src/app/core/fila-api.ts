import { Observable } from 'rxjs';
import { ItemFila, Metricas, PedidoVenda, RespostaEnvio, StatusFila } from './fila.model';

/**
 * Contrato que as telas usam. Duas implementações:
 * - FilaHttp: API real (Node + Postgres + workers);
 * - FilaSimulada: tudo no navegador, para a demo online.
 */
export abstract class FilaApi {
  abstract readonly modo: 'api' | 'simulado';
  abstract metricas(): Observable<Metricas>;
  abstract listar(filtro: { status?: StatusFila; limite?: number }): Observable<ItemFila[]>;
  abstract buscar(id: number): Observable<ItemFila>;
  abstract reprocessar(id: number): Observable<ItemFila>;
  abstract enviarPedido(pedido: PedidoVenda, chaveIdempotencia: string): Observable<RespostaEnvio>;
}
