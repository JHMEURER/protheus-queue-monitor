import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { FilaApi } from './fila-api';
import { ErroApi, ItemFila, Metricas, PedidoVenda, RespostaEnvio, StatusFila } from './fila.model';

@Injectable()
export class FilaHttp extends FilaApi {
  readonly modo = 'api' as const;
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  metricas(): Observable<Metricas> {
    return this.http.get<Metricas>(`${this.base}/metricas`).pipe(catchError(traduzirErro));
  }

  listar(filtro: { status?: StatusFila; limite?: number }): Observable<ItemFila[]> {
    let params = new HttpParams().set('limite', filtro.limite ?? 100);
    if (filtro.status) params = params.set('status', filtro.status);
    return this.http.get<ItemFila[]>(`${this.base}/fila`, { params }).pipe(catchError(traduzirErro));
  }

  buscar(id: number): Observable<ItemFila> {
    return this.http.get<ItemFila>(`${this.base}/fila/${id}`).pipe(catchError(traduzirErro));
  }

  reprocessar(id: number): Observable<ItemFila> {
    return this.http.post<ItemFila>(`${this.base}/fila/${id}/reprocessar`, null).pipe(catchError(traduzirErro));
  }

  enviarPedido(pedido: PedidoVenda, chave: string): Observable<RespostaEnvio> {
    const headers = new HttpHeaders({ 'Idempotency-Key': chave });
    return this.http
      .post<ItemFila>(`${this.base}/pedidos-venda`, pedido, { headers, observe: 'response' })
      .pipe(
        map((r) => ({ item: r.body as ItemFila, novo: r.status === 202 })),
        catchError(traduzirErro),
      );
  }
}

function traduzirErro(e: HttpErrorResponse) {
  const corpo = e.error as { erro?: string; detalhes?: { campo: string; mensagem: string }[] } | null;
  const detalhes = corpo?.detalhes?.map((d) => `${d.campo}: ${d.mensagem}`).join('; ');
  const mensagem =
    e.status === 0
      ? 'API fora do ar. Suba o protheus-queue-bridge com docker compose up.'
      : [corpo?.erro ?? e.message, detalhes].filter(Boolean).join(' — ');
  return throwError(() => new ErroApi(e.status, mensagem));
}
