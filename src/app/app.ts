import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PoMenuItem, PoMenuModule, PoToolbarModule } from '@po-ui/ng-components';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, PoToolbarModule, PoMenuModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly menus: PoMenuItem[] = [
    { label: 'Painel da fila', link: '/', icon: 'an an-squares-four', shortLabel: 'Painel' },
    { label: 'Novo pedido', link: '/novo-pedido', icon: 'an an-plus-circle', shortLabel: 'Pedido' },
    {
      label: 'API (protheus-queue-bridge)',
      link: 'https://github.com/JHMEURER/protheus-queue-bridge',
      icon: 'an an-github-logo',
      shortLabel: 'API',
    },
  ];
}
