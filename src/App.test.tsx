import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test } from 'vitest';
import { App } from './App';
import { LocalDemoRepository } from './services/localDemoRepository';

describe('MateGestão End-to-End UI Flows', () => {
  let repo: LocalDemoRepository;

  beforeEach(() => {
    localStorage.clear();
    repo = new LocalDemoRepository();
  });

  test('full flow across Compras, Estoque, Config and Vendas/Sorteios', async () => {
    const user = userEvent.setup();
    render(<App repository={repo} />);

    // 1. Login via Demo button
    const demoBtn = await screen.findByRole('button', { name: /Entrar Usuário 1/i });
    await user.click(demoBtn);

    await screen.findByText('Novo Pedido de Compra');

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

    // 2 * 90 = 180 + 20 frete = 200 BRL / 2 = 100 BRL/un * 1400 = Gs. 140.000
    expect(await screen.findByText('Gs. 140.000')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Registrar Compra e Dar Entrada/i }));
    await screen.findByText(/Compra registrada/i);

    // 3. Estoque: buscar novo produto e checar preço sugerido (140.000 * 1.4 = 196.000 -> 200.000)
    await user.click(screen.getByRole('button', { name: 'Estoque' }));
    const searchInput = await screen.findByLabelText('Buscar no estoque');
    await user.type(searchInput, 'Chaleira');

    const chaleiraCard = (await screen.findByText('Chaleira Inox Tereré')).closest('article')!;
    expect(within(chaleiraCard).getByText('Saldo: 2 un.')).toBeInTheDocument();
    expect(within(chaleiraCard).getByText('Gs. 200.000')).toBeInTheDocument();

    // 4. Config: alterar para 50% Margem sobre venda e arredondamento Gs. 1.000
    await user.click(screen.getByRole('button', { name: 'Config' }));
    await screen.findByText('Parâmetros de Precificação');

    await user.click(screen.getByRole('button', { name: '50%' }));
    await user.click(screen.getByRole('button', { name: /Margem sobre venda/i }));
    await user.click(screen.getByRole('button', { name: /Múltiplos de Gs\. 1\.000/i }));
    await user.click(screen.getByRole('button', { name: /Salvar e Recalcular Preços/i }));

    await screen.findByText(/Parâmetros salvos/i);

    // Voltar para Estoque: 140.000 / (1 - 0.5) = Gs. 280.000
    await user.click(screen.getByRole('button', { name: 'Estoque' }));
    const searchAfter = await screen.findByLabelText('Buscar no estoque');
    await user.clear(searchAfter);
    await user.type(searchAfter, 'Chaleira');

    const updatedCard = (await screen.findByText('Chaleira Inox Tereré')).closest('article')!;
    expect(within(updatedCard).getByText('Gs. 280.000')).toBeInTheDocument();

    // 5. Vendas e Sorteios: montar Kit / Sorteio com múltiplos itens
    await user.click(screen.getByRole('button', { name: 'Vendas' }));
    await screen.findByText('Total Vendido');

    await user.click(screen.getByRole('button', { name: /Kit \/ Sorteio/i }));
    await user.type(screen.getByLabelText(/Nome do Kit \/ Sorteio/i), 'Sorteio Chaleira VIP');

    const select = screen.getByLabelText(/Montar itens do Kit/i);
    const chaleiraOption = within(select)
      .getAllByRole('option')
      .find((opt) => opt.textContent?.includes('Chaleira Inox Tereré'))!;
    await user.selectOptions(select, chaleiraOption.getAttribute('value')!);
    await user.click(screen.getByRole('button', { name: 'Adicionar item à venda' }));

    const numbersQty = screen.getByLabelText('Qtd. de Números');
    await user.clear(numbersQty);
    await user.type(numbersQty, '40');

    const numberPrice = screen.getByLabelText(/Valor do Número/i);
    await user.clear(numberPrice);
    await user.type(numberPrice, '10000');

    await user.click(screen.getByRole('button', { name: /Registrar Sorteio e Baixar Estoque/i }));

    await screen.findByText('Sorteio Chaleira VIP');

    // Verificar baixa individual no estoque (de 2 para 1)
    await user.click(screen.getByRole('button', { name: 'Estoque' }));
    const searchFinal = await screen.findByLabelText('Buscar no estoque');
    await user.clear(searchFinal);
    await user.type(searchFinal, 'Chaleira');

    await waitFor(() => {
      const card = screen.getByText('Chaleira Inox Tereré').closest('article')!;
      expect(within(card).getByText('Saldo: 1 un.')).toBeInTheDocument();
    });
  });
});
