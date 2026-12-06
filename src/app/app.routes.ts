import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/painel/painel').then((m) => m.Painel), title: 'Painel da fila' },
  {
    path: 'novo-pedido',
    loadComponent: () => import('./pages/novo-pedido/novo-pedido').then((m) => m.NovoPedido),
    title: 'Novo pedido',
  },
  { path: '**', redirectTo: '' },
];
