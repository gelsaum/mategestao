import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { App } from './App';
import { getCurrentMonthStartIso, getLocalTodayIso } from './domain/pricing';
import { LocalDemoRepository } from './services/localDemoRepository';

describe('Ateliê do Mate End-to-End UI Flows', () => {
  let repo: LocalDemoRepository;

  beforeEach(() => {
    localStorage.clear();
    repo = new LocalDemoRepository();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test('full flow across Compras, Estoque, Config, Vendas/Tapadita (R$ + Gs.) and Caixa', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    // 1. Logo on Auth screen + Login via Demo button
    expect(await screen.findByAltText('Logo Ateliê do Mate')).toBeInTheDocument();
    const demoBtn = await screen.findByRole('button', { name: /Entrar Usuário 1/i });
    await user.click(demoBtn);

    await screen.findByText('Novo Pedido de Compra');
    expect(screen.getByAltText('Ateliê do Mate')).toBeInTheDocument();

    // 2. Compras: autocadastro de novo produto com frete rateado
    const rateInput = screen.getByLabelText(/Cotação travada/i);
    await user.clear(rateInput);
    await user.type(rateInput, '1400');

    const freightInput = screen.getByLabelText(/Frete total/i);
    await user.clear(freightInput);
    await user.type(freightInput, '20');

    const productInput = screen.getByLabelText(/Produto \(existente ou novo\)/i);
    await user.type(productInput, 'Chaleira Inox Tereré');

    const qtyInput = screen.getByLabelText('Qtd.');
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');

    const priceInput = screen.getByLabelText(/Valor unit\. \(R\$\)/i);
    await user.type(priceInput, '90');

    await user.click(screen.getByRole('button', { name: /Adicionar item/i }));

    expect(await screen.findByText('Gs. 140.000')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Registrar Compra e Dar Entrada/i }));
    await screen.findByText(/Compra registrada/i);

    // 3. Estoque: buscar novo produto e checar custo real em destaque (sem Preço Sugerido)
    await user.click(screen.getByRole('button', { name: 'Estoque' }));
    const searchInput = await screen.findByLabelText('Buscar no estoque');
    await user.type(searchInput, 'Chaleira');

    const chaleiraCard = (await screen.findByText('Chaleira Inox Tereré')).closest('article')!;
    expect(within(chaleiraCard).getByText('Saldo: 2 un.')).toBeInTheDocument();
    expect(within(chaleiraCard).getByText('Gs. 140.000')).toBeInTheDocument();
    expect(within(chaleiraCard).getByText('Gs. 280.000')).toBeInTheDocument();
    expect(within(chaleiraCard).queryByText(/Preço Sugerido/i)).not.toBeInTheDocument();

    // 4. Config: alterar para 50% Margem sobre venda e arredondamento Gs. 1.000
    await user.click(screen.getByRole('button', { name: 'Config' }));
    await screen.findByText('Parâmetros de Precificação');

    await user.click(screen.getByRole('button', { name: '50%' }));
    await user.click(screen.getByRole('button', { name: /Margem sobre venda/i }));
    await user.click(screen.getByRole('button', { name: /Múltiplos de Gs\. 1\.000/i }));
    await user.click(screen.getByRole('button', { name: /Salvar e Recalcular Preços/i }));

    await screen.findByText(/Parâmetros salvos/i);

    // 5. Vendas e Sorteios: checar filtro de período (início do mês até hoje) e Tapadita R$ + Gs.
    const navVendas = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(navVendas).getByRole('button', { name: /Vendas/i }));
    await screen.findByText('Total Vendido');

    expect(screen.getByLabelText('De')).toHaveValue(getCurrentMonthStartIso());
    expect(screen.getByLabelText('Até')).toHaveValue(getLocalTodayIso());

    await user.click(screen.getByRole('button', { name: /Kit \/ Sorteio/i }));
    await user.type(screen.getByLabelText(/Nome do Kit \/ Tapadita/i), 'Tapadita Chaleira VIP');

    const searchCombo = screen.getByLabelText(/Montar itens do Kit/i);
    await user.click(searchCombo);
    await user.type(searchCombo, 'Inox Terere');
    await user.click(await screen.findByRole('option', { name: /Chaleira Inox Tereré/i }));
    await user.click(screen.getByRole('button', { name: 'Adicionar item à venda' }));

    // 25 números em Gs. (10.000) + 25 números em R$ (7) => Cotação 1.428,57 Gs./R$
    expect(await screen.findByText(/1 R\$ = 1\.428,57 Gs\./i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Registrar Sorteio e Baixar Estoque/i }));
    await screen.findByText('Tapadita Chaleira VIP');

    // 6. Caixa: verificar saldos e converter Gs. -> R$ salvando a cotação
    await user.click(screen.getByRole('button', { name: 'Caixa' }));
    await screen.findByText('Caixa em Real');
    await screen.findByText('Caixa Guarani');

    await user.type(screen.getByLabelText(/Retirou em Gs\./i), '142000');
    await user.type(screen.getByLabelText(/Entrou em R\$/i), '100');
    expect(await screen.findByText(/1 R\$ = 1\.420,00 Gs\./i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Registrar Conversão no Caixa/i }));
    await screen.findByText(/Conversão registrada no Caixa/i);

    // Verificar baixa individual no estoque (de 2 para 1)
    await user.click(screen.getByRole('button', { name: 'Estoque' }));
    const searchFinal = await screen.findByLabelText('Buscar no estoque');
    await user.clear(searchFinal);
    await user.type(searchFinal, 'Chaleira');

    await waitFor(() => {
      const card = screen.getByText('Chaleira Inox Tereré').closest('article')!;
      expect(within(card).getByText('Saldo: 1 un.')).toBeInTheDocument();
    });
  }, 15000);

  test('covers Vendas period presets, single sale in BRL, and Caixa manual entry', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    // Vendas: testar venda avulsa em R$ e presets de período
    const navPre = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(navPre).getByRole('button', { name: /Vendas/i }));
    await screen.findByText('Total Vendido');

    await user.click(screen.getByRole('button', { name: '7d' }));
    await user.click(screen.getByRole('button', { name: 'Tudo' }));
    await user.click(screen.getByRole('button', { name: 'Mês' }));

    await user.click(screen.getByRole('button', { name: 'Adicionar item à venda' }));
    await user.click(screen.getByRole('button', { name: 'Em R$' }));
    const brlInput = screen.getByLabelText(/Valor cobrado em Real/i);
    await user.clear(brlInput);
    await user.type(brlInput, '80');

    await user.click(screen.getByRole('button', { name: /Registrar Venda e Baixar Estoque/i }));
    await screen.findByText(/Venda registrada no estoque e no Caixa/i);

    // Expand sale card to verify SaleHistoryCard details
    const saleCardBtn = screen.getAllByRole('button', { name: /R\$\s*80,00/i })[0];
    await user.click(saleCardBtn);
    expect(await screen.findByText(/Itens baixados do estoque/i)).toBeInTheDocument();

    // Caixa: testar lançamento manual e filtros
    await user.click(screen.getByRole('button', { name: 'Caixa' }));
    await screen.findByText('Caixa em Real');

    await user.click(screen.getByRole('button', { name: /Entrada \/ Retirada/i }));
    await user.type(screen.getByLabelText(/Valor \(R\$\)/i), '150');
    await user.type(screen.getByLabelText('Descrição'), 'Aporte extra');
    await user.click(screen.getByRole('button', { name: /Registrar Lançamento/i }));

    await screen.findByText('Aporte extra');
    await user.click(screen.getByRole('button', { name: 'Manuais' }));
    expect(screen.getByText('Aporte extra')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Conversões' }));
    await user.click(screen.getByRole('button', { name: 'Todos' }));
    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: /Vendas/i }));
    await screen.findByText('Total Vendido');
  });

  test('simulates custom profit in Orçamento and creates & receives installment in Crédito', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    // Global alert banner should appear from seed credit account (due in 2 days)
    expect(await screen.findByText(/parcela próxima ou vencida/i)).toBeInTheDocument();

    // Go to Orçam. tab
    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: /Orçam\./i }));
    await screen.findByRole('heading', { level: 2, name: 'Simulador de Orçamento' });

    // Select Cuia Porongo Premium (cost 65.000) via smart search and test 60% profit
    const quoteCombo = screen.getByLabelText('Produto do estoque');
    await user.click(quoteCombo);
    await user.type(quoteCombo, 'Porongo');
    await user.click(await screen.findByRole('option', { name: /Cuia Porongo Premium/i }));
    await user.click(screen.getByRole('button', { name: '60%' }));

    // 65.000 * 1.6 = 104.000 -> rounded 5.000 = Gs. 105.000
    expect((await screen.findAllByText('Gs. 105.000')).length).toBeGreaterThanOrEqual(1);

    // Add first item with 60% profit
    await user.click(screen.getByRole('button', { name: 'Adicionar ao orçamento' }));
    expect(await screen.findByText('Itens do Orçamento (1)')).toBeInTheDocument();

    // Now select Bomba Inox Bojo 23cm (cost 38.000) and choose 100% profit (38.000 * 2 = 76.000 -> rounded 80.000)
    await user.click(quoteCombo);
    await user.type(quoteCombo, 'Bomba');
    await user.click(await screen.findByRole('option', { name: /Bomba Inox Bojo 23cm/i }));
    await user.click(screen.getByRole('button', { name: '100%' }));
    expect((await screen.findAllByText('Gs. 80.000')).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Adicionar ao orçamento' }));
    expect(await screen.findByText('Itens do Orçamento (2)')).toBeInTheDocument();

    // Both individual percentages stay saved (+60% and +100%) and sum = Gs. 185.000
    expect(screen.getAllByText(/\+60% Markup/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/\+100% Markup/i).length).toBeGreaterThanOrEqual(2);
    expect((await screen.findAllByText('Gs. 185.000')).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Copiar WhatsApp' }));

    // Save quote with customer name, verify Saved Quotes list, test "Virar Venda" (à vista)
    await user.type(
      screen.getByLabelText(/Nome do cliente ou referência do orçamento/i),
      'Cliente Salvo'
    );
    await user.click(screen.getByRole('button', { name: /Salvar Orçamento/i }));
    await screen.findByText('Orçamentos Salvos (1)');
    expect(screen.getByText('Cliente Salvo')).toBeInTheDocument();

    // Test direct cash sale handoff ("Virar Venda")
    await user.click(screen.getByRole('button', { name: /Virar Venda/i }));
    await screen.findByRole('button', { name: /Registrar Venda e Baixar Estoque/i });
    expect(screen.getByText('1x Cuia Porongo Premium')).toBeInTheDocument();
    expect(screen.getByText('1x Bomba Inox Bojo 23cm')).toBeInTheDocument();
    expect((await screen.findAllByText('Gs. 185.000')).length).toBeGreaterThanOrEqual(1);

    // Return to Orçam. and convert the saved quote into Credit Sale ("Parcelar")
    await user.click(within(nav).getByRole('button', { name: /Orçam\./i }));
    await user.click(await screen.findByRole('button', { name: /^Parcelar$/i }));
    await screen.findByText('Dados do Cliente & Prestação');

    const creditCustomerInput = screen.getByLabelText('Nome do cliente');
    await user.clear(creditCustomerInput);
    await user.type(creditCustomerInput, 'Ana Cliente');
    await user.click(screen.getByRole('button', { name: '+10%' }));
    expect((await screen.findAllByText('Gs. 203.500')).length).toBeGreaterThanOrEqual(1);
    await user.type(screen.getByLabelText(/Entrega \/ Entrada/i), '3500');
    await user.click(screen.getByRole('button', { name: '2x' }));
    expect((await screen.findAllByText('Gs. 100.000')).length).toBeGreaterThanOrEqual(1);
    await user.clear(screen.getByLabelText('1º Vencimento'));
    await user.type(screen.getByLabelText('1º Vencimento'), getLocalTodayIso());

    await user.click(screen.getByRole('button', { name: /Salvar Venda Parcelada/i }));
    await screen.findByText(/Parcelamento salvo com alertas de vencimento/i);

    // Open Prestações sub-tab inside Vendas
    await user.click(screen.getByRole('button', { name: /Prestações/i }));
    await user.click(screen.getByRole('button', { name: 'Em alerta' }));
    await user.click(screen.getByRole('button', { name: 'Em aberto' }));

    // Urgent alert list shows Ana Cliente's installment due today -> click Receber
    const receiveButtons = await screen.findAllByRole('button', { name: 'Receber' });
    await user.click(receiveButtons[0]);
    await screen.findByText(/Parcela recebida e lançada no Caixa/i);

    // Expand Ana Cliente card in Parcelamentos list
    const anaCardBtns = screen.getAllByRole('button', { name: /Ana Cliente/i });
    await user.click(anaCardBtns[anaCardBtns.length - 1]);
    await screen.findByText('Parcela 1/2');

    // Create a manual credit account via Crédito Manual form
    await user.click(screen.getByRole('button', { name: /Crédito Manual/i }));
    await screen.findByText('Novo Crédito / Parcelamento');
    await user.type(screen.getByLabelText('Nome do cliente'), 'Bruno Manual');
    await user.type(screen.getByLabelText(/Valor Total/i), '200000');
    await user.type(screen.getByLabelText(/Entrada/i), '50000');
    await user.click(screen.getByRole('button', { name: /Salvar Parcelamento/i }));
    expect(await screen.findByText('Bruno Manual')).toBeInTheDocument();
  }, 15000);

  test('edits a purchase order in Compras history and updates product in Estoque', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    // Expand first purchase order in history (seed order)
    await screen.findByText(/Histórico de Compras/i);
    const historyCards = screen.getAllByRole('button', { name: /R\$/i });
    await user.click(historyCards[0]);

    await user.click(await screen.findByRole('button', { name: /Editar pedido/i }));
    await screen.findByRole('heading', { level: 2, name: 'Editar Pedido de Compra' });

    const nameInput = screen.getByLabelText('Nome do item 1');
    await user.clear(nameInput);
    await user.type(nameInput, 'Erva Mate Editada');

    await user.click(screen.getByRole('button', { name: /Salvar Alterações do Pedido/i }));
    await screen.findByText(/Pedido de compra atualizado/i);

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: 'Estoque' }));
    expect(await screen.findByText('Erva Mate Editada')).toBeInTheDocument();
  });

  test('keeps low-stock quoted items visible with warning when sent from Orçamento to Venda', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: /Orçam\./i }));
    await screen.findByRole('heading', { level: 2, name: 'Simulador de Orçamento' });

    // Garrafa Térmica Inox 1L has stock 3 in seed data; request 5 units
    const quoteCombo = screen.getByLabelText('Produto do estoque');
    await user.click(quoteCombo);
    await user.type(quoteCombo, 'Garrafa');
    await user.click(await screen.findByRole('option', { name: /Garrafa Térmica Inox 1L/i }));

    const qtyInput = screen.getByLabelText('Quantidade no orçamento');
    await user.clear(qtyInput);
    await user.type(qtyInput, '5');

    await user.click(screen.getByRole('button', { name: /Enviar para Venda/i }));
    expect(await screen.findByText('5x Garrafa Térmica Inox 1L')).toBeInTheDocument();
    expect(await screen.findByText(/Sem saldo no estoque \(disp: 3 un\.\)/i)).toBeInTheDocument();
  });

  test('uploads, downloads, sets cover, deletes product photos in Estoque and shares photos in Orçamento', async () => {
    const createObjectURL = vi.fn(() => 'blob:test-image');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: 'Estoque' }));
    await screen.findByText('Bomba Inox Bojo 23cm');

    // Open photo modal for Bomba Inox Bojo 23cm
    await user.click(screen.getByRole('button', { name: 'Adicionar foto de Bomba Inox Bojo 23cm' }));
    await screen.findByRole('dialog', { name: 'Fotos de Bomba Inox Bojo 23cm' });

    const fileInput = screen.getByLabelText('Selecionar fotos do produto');
    const photo1 = new File([new Uint8Array([1, 2, 3])], 'bomba-1.jpg', { type: 'image/jpeg' });
    const photo2 = new File([new Uint8Array([4, 5, 6])], 'bomba-2.jpg', { type: 'image/jpeg' });
    await user.upload(fileInput, [photo1, photo2]);

    await screen.findByText('2/3 fotos salvas');

    // Select second photo, set as cover, download, then delete one
    await user.click(screen.getByRole('button', { name: 'Selecionar foto 2' }));
    await user.click(screen.getByRole('button', { name: /Usar como capa/i }));
    await screen.findByText(/Foto definida como capa do produto/i);

    await user.click(screen.getByRole('button', { name: /Baixar foto/i }));
    await screen.findByText(/Foto baixada!/i);
    expect(clickSpy).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Excluir foto/i }));
    await screen.findByText('1/3 fotos salvas');

    await user.click(screen.getByRole('button', { name: 'Fechar fotos' }));
    await screen.findByText('Fotos (1/3)');

    // Go to Orçamento and verify Enviar Fotos (1) button works for Bomba Inox Bojo 23cm
    await user.click(within(nav).getByRole('button', { name: /Orçam\./i }));
    await screen.findByRole('heading', { level: 2, name: 'Simulador de Orçamento' });

    const quoteCombo = screen.getByLabelText('Produto do estoque');
    await user.click(quoteCombo);
    await user.type(quoteCombo, 'Bomba');
    await user.click(await screen.findByRole('option', { name: /Bomba Inox Bojo 23cm/i }));

    const sendPhotosBtn = await screen.findByRole('button', { name: /Enviar Fotos \(1\)/i });
    await user.click(sendPhotosBtn);
    await screen.findByText(/1 foto\(s\) baixada\(s\) para enviar no WhatsApp/i);
  });

  test('edits an existing sale in Vendas and reverses a linked sale directly from Caixa', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: /Vendas/i }));
    await screen.findByText('Venda balcão');

    // Expand seed sale card and edit it
    await user.click(screen.getByRole('button', { name: /Venda balcão/i }));
    await user.click(await screen.findByRole('button', { name: /Editar venda/i }));
    await screen.findByText(/Editando: Venda balcão/i);

    const descInput = screen.getByLabelText(/Descrição \/ Cliente/i);
    await user.clear(descInput);
    await user.type(descInput, 'Venda Editada Teste');

    await user.click(screen.getByRole('button', { name: /Salvar Alterações da Venda/i }));
    await screen.findByText(/Venda atualizada, estoque e Caixa recalculados/i);
    expect(await screen.findByText('Venda Editada Teste')).toBeInTheDocument();

    // Go to Caixa and reverse the sale right from cash movements list
    await user.click(within(nav).getByRole('button', { name: 'Caixa' }));
    await screen.findByText('Venda Editada Teste');

    await user.click(screen.getByRole('button', { name: /Estornar venda/i }));
    await user.click(screen.getByRole('button', { name: /Confirmar estorno/i }));
    await screen.findByText(/Registro cancelado, estoque e Caixa estornados/i);
    expect(screen.queryByText('Venda Editada Teste')).not.toBeInTheDocument();
  });

  test('saves fixed profit percent per product in Estoque and Orçamento and auto-loads it', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    await user.click(await screen.findByRole('button', { name: /Entrar Usuário 1/i }));
    await screen.findByText('Novo Pedido de Compra');

    const nav = screen.getByRole('navigation', { name: /Navegação principal/i });
    await user.click(within(nav).getByRole('button', { name: 'Estoque' }));
    await screen.findByText('Bomba Inox Bojo 23cm');

    await user.click(screen.getByRole('button', { name: 'Definir lucro fixo de Bomba Inox Bojo 23cm' }));
    const profitInput = screen.getByLabelText('Lucro fixo de Bomba Inox Bojo 23cm (%)');
    await user.clear(profitInput);
    await user.type(profitInput, '75');
    await user.click(screen.getByRole('button', { name: 'Salvar %' }));

    await screen.findByText(/Lucro fixo de \+75% salvo neste produto/i);
    expect(await screen.findByText('Lucro fixo: +75%')).toBeInTheDocument();

    // Go to Orçamento and verify picking Bomba Inox Bojo 23cm loads 75% automatically
    await user.click(within(nav).getByRole('button', { name: /Orçam\./i }));
    await screen.findByRole('heading', { level: 2, name: 'Simulador de Orçamento' });

    const quoteCombo = screen.getByLabelText('Produto do estoque');
    await user.click(quoteCombo);
    await user.type(quoteCombo, 'Bomba');
    await user.click(await screen.findByRole('option', { name: /Bomba Inox Bojo 23cm/i }));

    const quoteProfitInput = screen.getByLabelText(/% de Lucro do Orçamento/i) as HTMLInputElement;
    expect(quoteProfitInput.value).toBe('75');
    expect(await screen.findByText(/% fixa deste produto \(\+75%\)/i)).toBeInTheDocument();

    // Change to 80% in Orçamento and save directly to product
    await user.click(screen.getByRole('button', { name: '80%' }));
    await user.click(screen.getByRole('button', { name: /Salvar \+80% neste produto/i }));
    await screen.findByText(/Lucro fixo de \+80% salvo neste produto/i);
    expect(await screen.findByText(/% fixa deste produto \(\+80%\)/i)).toBeInTheDocument();
  });
});
