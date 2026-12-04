import { beforeEach, describe, expect, test } from 'vitest';
import { calculateCashBalances } from '../domain/pricing';
import { LocalDemoRepository } from './localDemoRepository';

describe('LocalDemoRepository', () => {
  let repo: LocalDemoRepository;

  beforeEach(() => {
    localStorage.clear();
    repo = new LocalDemoRepository();
  });

  test('loads initial seed data and updates settings immutably', async () => {
    const initial = await repo.loadAllData();
    expect(initial.products.length).toBeGreaterThanOrEqual(5);
    expect(initial.settings.profitPercent).toBe(40);
    expect(initial.cashMovements.length).toBeGreaterThanOrEqual(3);

    const updated = await repo.updateSettings({
      profitPercent: 50,
      pricingMode: 'margin',
      roundingStep: 1000,
    });
    expect(updated.profitPercent).toBe(50);

    const reloaded = await repo.loadAllData();
    expect(reloaded.settings.pricingMode).toBe('margin');
    expect(reloaded.settings.roundingStep).toBe(1000);
  });

  test('auto-registers new product, blends cost, and deducts purchase from Caixa R$', async () => {
    const before = await repo.loadAllData();
    const beforeCash = calculateCashBalances(before.cashMovements);

    await repo.createPurchaseOrder({
      purchaseDate: '2026-12-01',
      exchangeRate: 1400,
      freightBrl: 30,
      notes: 'Compra teste',
      deductFromCash: true,
      items: [
        { productName: '  Cuia   Porongo Premium ', quantity: 5, unitPriceBrl: 50 }, // 250
        { productName: 'Porta Erva Térmico', quantity: 2, unitPriceBrl: 25 }, // 50
      ],
    });

    const data = await repo.loadAllData();
    const cuia = data.products.find((p) => p.name === 'Cuia Porongo Premium');
    const portaErva = data.products.find((p) => p.name === 'Porta Erva Térmico');
    const afterCash = calculateCashBalances(data.cashMovements);

    expect(cuia?.stockQty).toBe(10);
    expect(portaErva?.stockQty).toBe(2);
    expect(portaErva?.realUnitCostPyg).toBeGreaterThan(0);
    expect(portaErva?.lastUnitCostPyg).toBe(portaErva?.realUnitCostPyg);
    // Cuia had 5 un. at 65.000, bought 5 un. at higher cost (~77.000) -> average < lastUnitCostPyg
    expect(cuia!.lastUnitCostPyg).toBeGreaterThan(cuia!.realUnitCostPyg);
    // 250 + 50 + 30 = 330 BRL deducted from Caixa R$
    expect(afterCash.balanceBrl).toBe(Number((beforeCash.balanceBrl - 330).toFixed(2)));
  });

  test('handles dual-currency Tapadita cash credit and reverts stock + cash on delete', async () => {
    const before = await repo.loadAllData();
    const beforeCash = calculateCashBalances(before.cashMovements);
    const cuia = before.products.find((p) => p.id === 'prod-cuia-porongo')!;
    const bomba = before.products.find((p) => p.id === 'prod-bomba-inox')!;

    await repo.createSale({
      saleDate: '2026-12-01',
      saleType: 'raffle',
      title: 'Tapadita Kit Natal',
      raffleInputMode: 'numbers',
      raffleNumbersQty: 25,
      raffleNumberPricePyg: 10000,
      raffleNumbersBrlQty: 25,
      raffleNumberPriceBrl: 7,
      exchangeRate: 1428.5714,
      receivedPyg: 250000,
      receivedBrl: 175,
      referenceRetailPyg: 150000,
      totalRevenuePyg: 500000,
      items: [
        { productId: cuia.id, quantity: 2, unitReferencePricePyg: 95000 },
        { productId: bomba.id, quantity: 1, unitReferencePricePyg: 55000 },
      ],
    });

    const afterSale = await repo.loadAllData();
    const afterCash = calculateCashBalances(afterSale.cashMovements);
    expect(afterSale.products.find((p) => p.id === cuia.id)?.stockQty).toBe(cuia.stockQty - 2);
    expect(afterSale.products.find((p) => p.id === bomba.id)?.stockQty).toBe(bomba.stockQty - 1);
    expect(afterCash.balancePyg).toBe(beforeCash.balancePyg + 250000);
    expect(afterCash.balanceBrl).toBe(Number((beforeCash.balanceBrl + 175).toFixed(2)));

    const createdRaffle = afterSale.sales[0];
    expect(createdRaffle.exchangeRate).toBe(1428.5714);

    // Guard against overselling
    await expect(
      repo.createSale({
        saleDate: '2026-12-01',
        saleType: 'single',
        receivedPyg: 95000,
        receivedBrl: 0,
        referenceRetailPyg: 95000,
        totalRevenuePyg: 95000,
        items: [{ productId: cuia.id, quantity: 999, unitReferencePricePyg: 95000 }],
      })
    ).rejects.toThrow(/Estoque insuficiente/i);

    // Restore stock & cash on delete
    await repo.deleteSale(createdRaffle.id);
    const afterDelete = await repo.loadAllData();
    const restoredCash = calculateCashBalances(afterDelete.cashMovements);
    expect(afterDelete.products.find((p) => p.id === cuia.id)?.stockQty).toBe(cuia.stockQty);
    expect(restoredCash.balancePyg).toBe(beforeCash.balancePyg);
    expect(restoredCash.balanceBrl).toBe(beforeCash.balanceBrl);
  });

  test('records cash exchange (Gs. -> R$) with implied exchange rate and blocks deleting sale movements directly', async () => {
    const before = await repo.loadAllData();
    const beforeCash = calculateCashBalances(before.cashMovements);

    await repo.createCashExchange({
      movementDate: '2026-12-01',
      direction: 'pyg_to_brl',
      amountPyg: 284000,
      amountBrl: 200,
      description: 'Câmbio para pedido',
    });

    const after = await repo.loadAllData();
    const afterCash = calculateCashBalances(after.cashMovements);

    expect(after.cashMovements[0].exchangeRate).toBe(1420);
    expect(afterCash.balancePyg).toBe(beforeCash.balancePyg - 284000);
    expect(afterCash.balanceBrl).toBe(Number((beforeCash.balanceBrl + 200).toFixed(2)));

    const saleMov = after.cashMovements.find((m) => m.movementType === 'sale_in')!;
    await expect(repo.deleteCashMovement(saleMov.id)).rejects.toThrow(
      /estornadas na origem/i
    );
  });

  test('creates credit account with down payment & stock deduction, pays/reverts installment, and deletes', async () => {
    const before = await repo.loadAllData();
    const beforeCash = calculateCashBalances(before.cashMovements);
    const cuia = before.products.find((p) => p.id === 'prod-cuia-porongo')!;

    await repo.createCreditAccount({
      customerName: 'Carlos Teste',
      description: 'Cuia 2x',
      saleDate: '2026-12-02',
      currency: 'PYG',
      totalAmount: 200000,
      downPayment: 50000,
      installmentsCount: 2,
      firstDueDate: '2026-12-04',
      intervalDays: 30,
      alertDaysBefore: 3,
      items: [{ productId: cuia.id, quantity: 1 }],
      deductStock: true,
    });

    const afterCreate = await repo.loadAllData();
    const afterDownCash = calculateCashBalances(afterCreate.cashMovements);
    expect(afterCreate.products.find((p) => p.id === cuia.id)?.stockQty).toBe(cuia.stockQty - 1);
    expect(afterDownCash.balancePyg).toBe(beforeCash.balancePyg + 50000);

    const createdAccount = afterCreate.creditAccounts[0];
    expect(createdAccount.installments).toHaveLength(2);
    expect(createdAccount.installments[0].amount).toBe(75000);

    await repo.payCreditInstallment(createdAccount.installments[0].id, '2026-12-02', true);
    const afterPay = await repo.loadAllData();
    const afterPayCash = calculateCashBalances(afterPay.cashMovements);
    expect(afterPayCash.balancePyg).toBe(beforeCash.balancePyg + 125000);

    await repo.unpayCreditInstallment(createdAccount.installments[0].id);
    const afterUnpay = await repo.loadAllData();
    const afterUnpayCash = calculateCashBalances(afterUnpay.cashMovements);
    expect(afterUnpayCash.balancePyg).toBe(beforeCash.balancePyg + 50000);

    await repo.deleteCreditAccount(createdAccount.id);
    const afterDelete = await repo.loadAllData();
    expect(afterDelete.creditAccounts.some((a) => a.id === createdAccount.id)).toBe(false);
  });

  test('edits an existing purchase order, renames item without duplicates, and recalculates stock/cost', async () => {
    await repo.createPurchaseOrder({
      purchaseDate: '2026-12-01',
      exchangeRate: 1400,
      freightBrl: 0,
      deductFromCash: true,
      notes: 'Pedido original',
      items: [
        {
          productName: 'Termo Errado',
          quantity: 2,
          unitPriceBrl: 50,
        },
      ],
    });

    const afterCreate = await repo.loadAllData();
    const createdOrder = afterCreate.purchaseOrders[0];
    const cashAfterCreate = calculateCashBalances(afterCreate.cashMovements);

    await repo.updatePurchaseOrder(createdOrder.id, {
      purchaseDate: '2026-12-02',
      exchangeRate: 1500,
      freightBrl: 20,
      deductFromCash: true,
      notes: 'Pedido corrigido',
      items: [
        {
          productName: 'Termo Correto',
          quantity: 4,
          unitPriceBrl: 60,
        },
      ],
    });

    const afterEdit = await repo.loadAllData();
    const editedOrder = afterEdit.purchaseOrders.find((o) => o.id === createdOrder.id)!;
    const renamedProduct = afterEdit.products.find((p) => p.id === createdOrder.items[0].productId)!;
    const cashAfterEdit = calculateCashBalances(afterEdit.cashMovements);

    expect(editedOrder.notes).toBe('Pedido corrigido');
    expect(editedOrder.merchandiseTotalBrl).toBe(240);
    expect(editedOrder.freightBrl).toBe(20);
    expect(editedOrder.totalCostPyg).toBe(390000); // 260 * 1500
    expect(afterEdit.products.some((p) => p.name === 'Termo Errado')).toBe(false);
    expect(renamedProduct.name).toBe('Termo Correto');
    expect(renamedProduct.stockQty).toBe(4);
    // Unit cost BRL = (240 + 20) / 4 = 65 -> 65 * 1500 = 97.500 Gs.
    expect(renamedProduct.realUnitCostPyg).toBe(97500);
    expect(renamedProduct.lastUnitCostPyg).toBe(97500);
    // Cash difference: originally -100 BRL, now -260 BRL => net -160 BRL
    expect(cashAfterEdit.balanceBrl).toBeCloseTo(cashAfterCreate.balanceBrl - 160, 2);
  });

  test('creates and deletes saved quotes cleanly', async () => {
    await repo.createSavedQuote({
      customerName: 'Cliente Orçamento',
      quoteDate: '2026-12-02',
      exchangeRate: 1400,
      totalCostPyg: 103000,
      totalPricePyg: 185000,
      items: [
        {
          productId: 'prod-cuia-porongo',
          productName: 'Cuia Porongo Premium',
          quantity: 1,
          profitPercent: 60,
          pricingMode: 'markup',
          roundingStep: 5000,
          unitCostPyg: 65000,
          unitPricePyg: 105000,
        },
      ],
    });

    const loaded = await repo.loadAllData();
    expect(loaded.savedQuotes).toHaveLength(1);
    expect(loaded.savedQuotes[0].customerName).toBe('Cliente Orçamento');
    expect(loaded.savedQuotes[0].totalPricePyg).toBe(185000);

    await repo.deleteSavedQuote(loaded.savedQuotes[0].id);
    const afterDelete = await repo.loadAllData();
    expect(afterDelete.savedQuotes).toHaveLength(0);
  });

  test('uploads up to 3 product images, changes cover, enforces limit, and deletes cleanly', async () => {
    const productId = 'prod-cuia-porongo';
    const makeImage = (name: string) =>
      new File([new Uint8Array([1, 2, 3, 4])], name, { type: 'image/jpeg' });

    const img1 = await repo.uploadProductImage(productId, makeImage('foto1.jpg'));
    const img2 = await repo.uploadProductImage(productId, makeImage('foto2.jpg'));
    const img3 = await repo.uploadProductImage(productId, makeImage('foto3.jpg'));

    expect(img1.sortOrder).toBe(0);
    expect(img2.sortOrder).toBe(1);
    expect(img3.sortOrder).toBe(2);
    expect(img1.url.startsWith('data:image/')).toBe(true);

    await expect(
      repo.uploadProductImage(productId, makeImage('foto4.jpg'))
    ).rejects.toThrow(/Limite máximo de 3 fotos/i);

    // Promote img3 as cover
    await repo.setPrimaryProductImage(productId, img3.id);
    const afterPrimary = await repo.loadAllData();
    const updatedProd = afterPrimary.products.find((p) => p.id === productId)!;
    expect(updatedProd.images.map((i) => i.id)).toEqual([img3.id, img1.id, img2.id]);
    expect(updatedProd.images.map((i) => i.sortOrder)).toEqual([0, 1, 2]);

    // Delete middle image (img1) and verify sortOrder re-sequencing
    await repo.deleteProductImage(productId, img1.id);
    const afterDelete = await repo.loadAllData();
    const afterDelProd = afterDelete.products.find((p) => p.id === productId)!;
    expect(afterDelProd.images.map((i) => i.id)).toEqual([img3.id, img2.id]);
    expect(afterDelProd.images.map((i) => i.sortOrder)).toEqual([0, 1]);
  });

  test('records active user email on cash movements created after sign in', async () => {
    await repo.signIn('socio@ateliedomate.app', '123456');
    await repo.createManualCashMovement({
      movementDate: '2026-12-04',
      movementType: 'manual_in',
      currency: 'BRL',
      amount: 100,
      description: 'Aporte teste log',
    });

    const loaded = await repo.loadAllData();
    const created = loaded.cashMovements.find((m) => m.description === 'Aporte teste log');
    expect(created).toBeDefined();
    expect(created?.createdByEmail).toBe('socio@ateliedomate.app');
  });

  test('updates and clears defaultProfitPercent on a product', async () => {
    await repo.updateProductDefaultProfit('prod-cuia-porongo', 65);
    const updated = await repo.loadAllData();
    expect(updated.products.find((p) => p.id === 'prod-cuia-porongo')?.defaultProfitPercent).toBe(65);

    await repo.updateProductDefaultProfit('prod-cuia-porongo', null);
    const cleared = await repo.loadAllData();
    expect(
      cleared.products.find((p) => p.id === 'prod-cuia-porongo')?.defaultProfitPercent
    ).toBeNull();
  });

  test('saves optional defaultProfitPercent on products created or restocked via purchase order', async () => {
    await repo.createPurchaseOrder({
      purchaseDate: '2026-12-04',
      exchangeRate: 1400,
      freightBrl: 0,
      deductFromCash: false,
      items: [
        {
          productName: 'Cuia Nova Margem Compra',
          quantity: 2,
          unitPriceBrl: 50,
          defaultProfitPercent: 55,
        },
      ],
    });

    const data = await repo.loadAllData();
    const created = data.products.find((p) => p.name === 'Cuia Nova Margem Compra');
    expect(created).toBeDefined();
    expect(created?.defaultProfitPercent).toBe(55);
  });
});
