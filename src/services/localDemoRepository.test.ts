import { beforeEach, describe, expect, test } from 'vitest';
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

  test('auto-registers new product and blends weighted average cost on existing product', async () => {
    await repo.createPurchaseOrder({
      purchaseDate: '2026-12-01',
      exchangeRate: 1400,
      freightBrl: 30,
      notes: 'Compra teste',
      items: [
        { productName: '  Cuia   Porongo Premium ', quantity: 5, unitPriceBrl: 50 },
        { productName: 'Porta Erva Térmico', quantity: 2, unitPriceBrl: 25 },
      ],
    });

    const data = await repo.loadAllData();
    const cuia = data.products.find((p) => p.name === 'Cuia Porongo Premium');
    const portaErva = data.products.find((p) => p.name === 'Porta Erva Térmico');

    expect(cuia?.stockQty).toBe(10); // 5 seed + 5 new
    expect(portaErva?.stockQty).toBe(2);
    expect(portaErva?.realUnitCostPyg).toBeGreaterThan(0);
  });

  test('deducts individual stock on raffle sale, blocks overselling, and restores stock on delete', async () => {
    const before = await repo.loadAllData();
    const cuia = before.products.find((p) => p.id === 'prod-cuia-porongo')!;
    const bomba = before.products.find((p) => p.id === 'prod-bomba-inox')!;

    await repo.createSale({
      saleDate: '2026-12-01',
      saleType: 'raffle',
      title: 'Sorteio Kit Chimarrão Natal',
      raffleInputMode: 'numbers',
      raffleNumbersQty: 50,
      raffleNumberPricePyg: 5000,
      referenceRetailPyg: 150000,
      totalRevenuePyg: 250000,
      items: [
        { productId: cuia.id, quantity: 2, unitReferencePricePyg: 95000 },
        { productId: bomba.id, quantity: 1, unitReferencePricePyg: 55000 },
      ],
    });

    const afterSale = await repo.loadAllData();
    expect(afterSale.products.find((p) => p.id === cuia.id)?.stockQty).toBe(cuia.stockQty - 2);
    expect(afterSale.products.find((p) => p.id === bomba.id)?.stockQty).toBe(bomba.stockQty - 1);

    const createdRaffle = afterSale.sales[0];
    expect(createdRaffle.totalRevenuePyg).toBe(250000);
    expect(createdRaffle.realProfitPyg).toBe(250000 - (cuia.realUnitCostPyg * 2 + bomba.realUnitCostPyg));

    // Guard against overselling
    await expect(
      repo.createSale({
        saleDate: '2026-12-01',
        saleType: 'single',
        referenceRetailPyg: 95000,
        totalRevenuePyg: 95000,
        items: [{ productId: cuia.id, quantity: 999, unitReferencePricePyg: 95000 }],
      })
    ).rejects.toThrow(/Estoque insuficiente/i);

    // Restore stock on delete
    await repo.deleteSale(createdRaffle.id);
    const afterDelete = await repo.loadAllData();
    expect(afterDelete.products.find((p) => p.id === cuia.id)?.stockQty).toBe(cuia.stockQty);
    expect(afterDelete.products.find((p) => p.id === bomba.id)?.stockQty).toBe(bomba.stockQty);
  });
});
