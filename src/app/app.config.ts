import {
  ApplicationConfig,
  importProvidersFrom,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withHashLocation } from '@angular/router';
import { PoHttpRequestModule } from '@po-ui/ng-components';

import { environment } from '../environments/environment';
import { FilaApi } from './core/fila-api';
import { FilaHttp } from './core/fila-http';
import { FilaSimulada } from './core/fila-simulada';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Hash na URL: funciona no GitHub Pages sem configuração de servidor.
    provideRouter(routes, withHashLocation()),
    provideHttpClient(),
    importProvidersFrom(PoHttpRequestModule),
    { provide: FilaApi, useClass: environment.modo === 'api' ? FilaHttp : FilaSimulada },
  ],
};
