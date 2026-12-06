import { App } from './app';

describe('App', () => {
  it('tem o painel e o formulário de pedido no menu', () => {
    const rotas = new App().menus.map((m) => m.link);
    expect(rotas).toContain('/');
    expect(rotas).toContain('/novo-pedido');
  });
});
