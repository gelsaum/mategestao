import type { SupabaseClient, User } from '@supabase/supabase-js';
import {
  calculatePurchaseAllocation,
  DEFAULT_APP_SETTINGS,
  normalizeProductName,
} from '../domain/pricing';
import { compressImageFile, MAX_PRODUCT_IMAGES } from '../domain/productImages';
import type {
  AppDataBundle,
  AppSettings,
  AuthUser,
  CashCurrency,
  CashMovement,
  CashMovementType,
  CreateCashExchangeInput,
  CreateCreditAccountInput,
  CreateManualCashMovementInput,
  CreatePurchaseOrderInput,
  CreateSaleInput,
  CreateSavedQuoteInput,
  CreditAccount,
  CreditInstallmentStatus,
  PricingCostBasis,
  PricingMode,
  Product,
  ProductImage,
  PurchaseOrder,
  RaffleInputMode,
  RoundingStep,
  Sale,
  SaleType,
  SavedQuote,
  SavedQuoteItem,
} from '../types/domain';
import type { DataRepository } from './repository';

const PRODUCT_IMAGES_BUCKET = 'product-images';

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapUser(user: User | null): AuthUser | null {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    email: user.email ?? 'usuario@mategestao.app',
  };
}

interface RawSettingsRow {
  profit_percent: number | string;
  pricing_mode: string;
  rounding_step: number;
  cost_basis?: string | null;
  updated_at?: string;
}

interface RawProductRow {
  id: string;
  name: string;
  normalized_name: string;
  stock_qty: number;
  real_unit_cost_pyg: number | string;
  last_unit_cost_pyg?: number | string | null;
  default_profit_percent?: number | string | null;
  created_at: string;
  updated_at: string;
}

interface RawPurchaseItemRow {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price_brl: number | string;
  share_percent: number | string;
  allocated_freight_brl: number | string;
  real_unit_cost_pyg: number | string;
}

interface RawPurchaseOrderRow {
  id: string;
  purchase_date: string;
  exchange_rate: number | string;
  freight_brl: number | string;
  merchandise_total_brl: number | string;
  total_cost_pyg: number | string;
  notes: string | null;
  created_at: string;
  purchase_items?: RawPurchaseItemRow[];
}

interface RawSaleItemRow {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_cost_pyg: number | string;
  unit_reference_price_pyg: number | string;
  unit_sold_price_pyg: number | string | null;
}

interface RawSaleRow {
  id: string;
  sale_date: string;
  sale_type: string;
  title: string | null;
  raffle_input_mode: string | null;
  raffle_numbers_qty: number | null;
  raffle_number_price_pyg: number | string | null;
  raffle_numbers_brl_qty: number | null;
  raffle_number_price_brl: number | string | null;
  exchange_rate: number | string | null;
  received_pyg: number | string | null;
  received_brl: number | string | null;
  reference_retail_pyg: number | string;
  total_cost_pyg: number | string;
  total_revenue_pyg: number | string;
  real_profit_pyg: number | string;
  created_at: string;
  sale_items?: RawSaleItemRow[];
}

interface RawCashMovementRow {
  id: string;
  movement_date: string;
  movement_type: string;
  delta_brl: number | string;
  delta_pyg: number | string;
  exchange_rate: number | string | null;
  description: string;
  sale_id: string | null;
  purchase_order_id: string | null;
  created_by_email?: string | null;
  created_at: string;
}

interface RawCreditInstallmentRow {
  id: string;
  credit_account_id: string;
  installment_number: number;
  due_date: string;
  amount: number | string;
  status: string;
  paid_at: string | null;
  cash_movement_id: string | null;
}

interface RawCreditAccountRow {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  description: string;
  sale_date: string;
  currency: string;
  exchange_rate: number | string | null;
  total_amount: number | string;
  down_payment: number | string;
  installments_count: number;
  alert_days_before: number;
  total_cost_pyg: number | string;
  notes: string | null;
  created_at: string;
  credit_installments?: RawCreditInstallmentRow[];
}

interface RawSavedQuoteRow {
  id: string;
  customer_name: string | null;
  quote_date: string;
  exchange_rate: number | string | null;
  total_cost_pyg: number | string;
  total_price_pyg: number | string;
  items: SavedQuoteItem[] | null;
  notes: string | null;
  created_at: string;
}

interface RawProductImageRow {
  id: string;
  product_id: string;
  storage_path: string;
  sort_order: number;
  created_at: string;
}

export class SupabaseRepository implements DataRepository {
  readonly mode = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async getCurrentUser(): Promise<AuthUser | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error) {
      throw new Error(error.message);
    }
    return mapUser(data.session?.user ?? null);
  }

  onAuthStateChange(callback: (user: AuthUser | null) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((_event, session) => {
      callback(mapUser(session?.user ?? null));
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }

  async signIn(email: string, password: string): Promise<AuthUser> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(
        error.message === 'Invalid login credentials'
          ? 'E-mail ou senha incorretos.'
          : error.message
      );
    }
    const mapped = mapUser(data.user);
    if (!mapped) {
      throw new Error('Sessão não retornada pelo Supabase.');
    }
    return mapped;
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  }

  async loadAllData(): Promise<AppDataBundle> {
    const [
      settingsRes,
      productsRes,
      productImagesRes,
      ordersRes,
      salesRes,
      cashRes,
      creditRes,
      quotesRes,
    ] = await Promise.all([
      this.client.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      this.client.from('products').select('*').order('name', { ascending: true }),
      this.client
        .from('product_images')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      this.client
        .from('purchase_orders')
        .select('*, purchase_items(*)')
        .order('purchase_date', { ascending: false })
        .order('created_at', { ascending: false }),
      this.client
        .from('sales')
        .select('*, sale_items(*)')
        .order('sale_date', { ascending: false })
        .order('created_at', { ascending: false }),
      this.client
        .from('cash_movements')
        .select('*')
        .order('movement_date', { ascending: false })
        .order('created_at', { ascending: false }),
      this.client
        .from('credit_accounts')
        .select('*, credit_installments(*)')
        .order('sale_date', { ascending: false })
        .order('created_at', { ascending: false }),
      this.client.from('saved_quotes').select('*').order('created_at', { ascending: false }),
    ]);

    if (settingsRes.error) throw new Error(settingsRes.error.message);
    if (productsRes.error) throw new Error(productsRes.error.message);
    const ignoreMissingProductImagesTable =
      productImagesRes.error?.code === '42P01' ||
      productImagesRes.error?.message?.includes('product_images');
    if (productImagesRes.error && !ignoreMissingProductImagesTable) {
      throw new Error(productImagesRes.error.message);
    }
    if (ordersRes.error) throw new Error(ordersRes.error.message);
    if (salesRes.error) throw new Error(salesRes.error.message);
    if (cashRes.error) throw new Error(cashRes.error.message);
    if (creditRes.error) throw new Error(creditRes.error.message);
    const ignoreMissingQuotesTable =
      quotesRes.error?.code === '42P01' ||
      quotesRes.error?.message?.includes('saved_quotes');
    if (quotesRes.error && !ignoreMissingQuotesTable) {
      throw new Error(quotesRes.error.message);
    }

    const rawSettings = settingsRes.data as RawSettingsRow | null;
    const settings: AppSettings = rawSettings
      ? {
          profitPercent: Number(rawSettings.profit_percent),
          pricingMode: (rawSettings.pricing_mode === 'margin' ? 'margin' : 'markup') as PricingMode,
          roundingStep: ([1, 1000, 5000].includes(Number(rawSettings.rounding_step))
            ? Number(rawSettings.rounding_step)
            : 5000) as RoundingStep,
          costBasis: (rawSettings.cost_basis === 'average'
            ? 'average'
            : 'replacement') as PricingCostBasis,
          updatedAt: rawSettings.updated_at,
        }
      : { ...DEFAULT_APP_SETTINGS };

    const imagesByProduct = new Map<string, ProductImage[]>();
    const rawImages = (
      productImagesRes.error ? [] : productImagesRes.data ?? []
    ) as RawProductImageRow[];
    for (const imgRow of rawImages) {
      const { data: urlData } = this.client.storage
        .from(PRODUCT_IMAGES_BUCKET)
        .getPublicUrl(imgRow.storage_path);
      const mappedImage: ProductImage = {
        id: imgRow.id,
        productId: imgRow.product_id,
        storagePath: imgRow.storage_path,
        url: urlData.publicUrl,
        sortOrder: Number(imgRow.sort_order),
        createdAt: imgRow.created_at,
      };
      const existing = imagesByProduct.get(imgRow.product_id) ?? [];
      imagesByProduct.set(imgRow.product_id, [...existing, mappedImage]);
    }

    const products: Product[] = ((productsRes.data ?? []) as RawProductRow[]).map((row) => {
      const avgCost = Number(row.real_unit_cost_pyg);
      const rawLast = row.last_unit_cost_pyg != null ? Number(row.last_unit_cost_pyg) : 0;
      const rawDefaultProfit =
        row.default_profit_percent != null ? Number(row.default_profit_percent) : null;
      return {
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        stockQty: Number(row.stock_qty),
        realUnitCostPyg: avgCost,
        lastUnitCostPyg: rawLast > 0 ? rawLast : avgCost,
        defaultProfitPercent:
          rawDefaultProfit != null && Number.isFinite(rawDefaultProfit) ? rawDefaultProfit : null,
        images: imagesByProduct.get(row.id) ?? [],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });

    const purchaseOrders: PurchaseOrder[] = ((ordersRes.data ?? []) as RawPurchaseOrderRow[]).map(
      (row) => ({
        id: row.id,
        purchaseDate: row.purchase_date,
        exchangeRate: Number(row.exchange_rate),
        freightBrl: Number(row.freight_brl),
        merchandiseTotalBrl: Number(row.merchandise_total_brl),
        totalCostPyg: Number(row.total_cost_pyg),
        notes: row.notes ?? undefined,
        createdAt: row.created_at,
        items: (row.purchase_items ?? []).map((item) => ({
          id: item.id,
          productId: item.product_id,
          productName: item.product_name,
          quantity: Number(item.quantity),
          unitPriceBrl: Number(item.unit_price_brl),
          sharePercent: Number(item.share_percent),
          allocatedFreightBrl: Number(item.allocated_freight_brl),
          realUnitCostPyg: Number(item.real_unit_cost_pyg),
        })),
      })
    );

    const sales: Sale[] = ((salesRes.data ?? []) as RawSaleRow[]).map((row) => {
      const totalRev = Number(row.total_revenue_pyg);
      const recPyg = row.received_pyg != null ? Number(row.received_pyg) : totalRev;
      const recBrl = row.received_brl != null ? Number(row.received_brl) : 0;

      return {
        id: row.id,
        saleDate: row.sale_date,
        saleType: (row.sale_type === 'raffle' ? 'raffle' : 'single') as SaleType,
        title: row.title ?? undefined,
        raffleInputMode: (row.raffle_input_mode as RaffleInputMode | null) ?? null,
        raffleNumbersQty: row.raffle_numbers_qty ?? null,
        raffleNumberPricePyg:
          row.raffle_number_price_pyg !== null ? Number(row.raffle_number_price_pyg) : null,
        raffleNumbersBrlQty: row.raffle_numbers_brl_qty ?? null,
        raffleNumberPriceBrl:
          row.raffle_number_price_brl != null ? Number(row.raffle_number_price_brl) : null,
        exchangeRate: row.exchange_rate != null ? Number(row.exchange_rate) : null,
        receivedPyg: recPyg,
        receivedBrl: recBrl,
        referenceRetailPyg: Number(row.reference_retail_pyg),
        totalCostPyg: Number(row.total_cost_pyg),
        totalRevenuePyg: totalRev,
        realProfitPyg: Number(row.real_profit_pyg),
        createdAt: row.created_at,
        items: (row.sale_items ?? []).map((item) => ({
          id: item.id,
          productId: item.product_id,
          productName: item.product_name,
          quantity: Number(item.quantity),
          unitCostPyg: Number(item.unit_cost_pyg),
          unitReferencePricePyg: Number(item.unit_reference_price_pyg),
          unitSoldPricePyg:
            item.unit_sold_price_pyg !== null ? Number(item.unit_sold_price_pyg) : null,
        })),
      };
    });

    const cashMovements: CashMovement[] = ((cashRes.data ?? []) as RawCashMovementRow[]).map(
      (row) => ({
        id: row.id,
        movementDate: row.movement_date,
        movementType: row.movement_type as CashMovementType,
        deltaBrl: Number(row.delta_brl),
        deltaPyg: Number(row.delta_pyg),
        exchangeRate: row.exchange_rate != null ? Number(row.exchange_rate) : null,
        description: row.description,
        saleId: row.sale_id,
        purchaseOrderId: row.purchase_order_id,
        createdByEmail: row.created_by_email ?? null,
        createdAt: row.created_at,
      })
    );

    const creditAccounts: CreditAccount[] = ((creditRes.data ?? []) as RawCreditAccountRow[]).map(
      (row) => ({
        id: row.id,
        customerName: row.customer_name,
        customerPhone: row.customer_phone ?? undefined,
        description: row.description,
        saleDate: row.sale_date,
        currency: (row.currency === 'BRL' ? 'BRL' : 'PYG') as CashCurrency,
        exchangeRate: row.exchange_rate != null ? Number(row.exchange_rate) : null,
        totalAmount: Number(row.total_amount),
        downPayment: Number(row.down_payment),
        installmentsCount: Number(row.installments_count),
        alertDaysBefore: Number(row.alert_days_before),
        totalCostPyg: Number(row.total_cost_pyg),
        notes: row.notes ?? undefined,
        createdAt: row.created_at,
        installments: (row.credit_installments ?? [])
          .map((inst) => ({
            id: inst.id,
            creditAccountId: inst.credit_account_id,
            installmentNumber: Number(inst.installment_number),
            dueDate: inst.due_date,
            amount: Number(inst.amount),
            status: (inst.status === 'paid' ? 'paid' : 'pending') as CreditInstallmentStatus,
            paidAt: inst.paid_at,
            cashMovementId: inst.cash_movement_id,
          }))
          .sort((a, b) => a.installmentNumber - b.installmentNumber),
      })
    );

    const savedQuotes: SavedQuote[] = (
      (quotesRes.error ? [] : quotesRes.data ?? []) as RawSavedQuoteRow[]
    ).map((row) => ({
      id: row.id,
      customerName: row.customer_name ?? undefined,
      quoteDate: row.quote_date,
      exchangeRate: row.exchange_rate != null ? Number(row.exchange_rate) : null,
      totalCostPyg: Number(row.total_cost_pyg),
      totalPricePyg: Number(row.total_price_pyg),
      items: Array.isArray(row.items) ? row.items : [],
      notes: row.notes ?? undefined,
      createdAt: row.created_at,
    }));

    return { settings, products, purchaseOrders, sales, cashMovements, creditAccounts, savedQuotes };
  }

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    const user = await this.getCurrentUser();
    const { data, error } = await this.client
      .from('app_settings')
      .upsert(
        {
          id: 1,
          profit_percent: settings.profitPercent,
          pricing_mode: settings.pricingMode,
          rounding_step: settings.roundingStep,
          cost_basis: settings.costBasis ?? 'replacement',
          updated_at: new Date().toISOString(),
          updated_by: user?.id ?? null,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (error) {
      throw new Error(error.message);
    }

    const row = data as RawSettingsRow;
    return {
      profitPercent: Number(row.profit_percent),
      pricingMode: (row.pricing_mode === 'margin' ? 'margin' : 'markup') as PricingMode,
      roundingStep: Number(row.rounding_step) as RoundingStep,
      costBasis: (row.cost_basis === 'average' ? 'average' : 'replacement') as PricingCostBasis,
      updatedAt: row.updated_at,
    };
  }

  async createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<void> {
    const { error } = await this.client.rpc('record_purchase_order', {
      p_purchase_date: input.purchaseDate,
      p_exchange_rate: input.exchangeRate,
      p_freight_brl: input.freightBrl,
      p_notes: input.notes ?? null,
      p_items: input.items.map((item) => ({
        product_name: item.productName.trim(),
        quantity: item.quantity,
        unit_price_brl: item.unitPriceBrl,
      })),
      p_deduct_from_cash: input.deductFromCash ?? true,
    });

    if (error) {
      throw new Error(error.message);
    }

    await this.applyPurchaseProfitOverrides(input.items);
  }

  private async applyPurchaseProfitOverrides(
    items: CreatePurchaseOrderInput['items']
  ): Promise<void> {
    const updates = items.filter(
      (item) =>
        typeof item.defaultProfitPercent === 'number' &&
        Number.isFinite(item.defaultProfitPercent) &&
        item.defaultProfitPercent >= 0 &&
        item.defaultProfitPercent < 1000
    );
    if (updates.length === 0) return;

    const now = new Date().toISOString();
    await Promise.all(
      updates.map((item) =>
        this.client
          .from('products')
          .update({
            default_profit_percent: Number((item.defaultProfitPercent as number).toFixed(2)),
            updated_at: now,
          })
          .eq('normalized_name', normalizeProductName(item.productName))
      )
    );
  }

  async updatePurchaseOrder(orderId: string, input: CreatePurchaseOrderInput): Promise<void> {
    if (input.exchangeRate <= 0) {
      throw new Error('Cotação do Real deve ser maior que zero.');
    }
    if (input.freightBrl < 0) {
      throw new Error('Frete não pode ser negativo.');
    }
    if (input.items.length === 0) {
      throw new Error('Adicione ao menos um item ao pedido.');
    }

    const [{ data: oldItemsRaw, error: oldErr }, { data: allProductsRaw, error: prodErr }] =
      await Promise.all([
        this.client
          .from('purchase_items')
          .select('id, product_id, product_name, quantity')
          .eq('purchase_order_id', orderId),
        this.client.from('products').select('id, name, normalized_name, stock_qty'),
      ]);

    if (oldErr) throw new Error(oldErr.message);
    if (prodErr) throw new Error(prodErr.message);

    const oldItems = (oldItemsRaw ?? []) as Array<{
      id: string;
      product_id: string;
      product_name: string;
      quantity: number;
    }>;

    const productsById = new Map<
      string,
      { id: string; name: string; normalizedName: string; stockQty: number }
    >();
    const productsByNorm = new Map<
      string,
      { id: string; name: string; normalizedName: string; stockQty: number }
    >();
    for (const row of (allProductsRaw ?? []) as Array<{
      id: string;
      name: string;
      normalized_name: string;
      stock_qty: number;
    }>) {
      const mapped = {
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        stockQty: Number(row.stock_qty),
      };
      productsById.set(mapped.id, mapped);
      productsByNorm.set(mapped.normalizedName, mapped);
    }

    const allocation = calculatePurchaseAllocation(
      input.items.map((item, idx) => ({
        id: `draft-${idx}`,
        productName: item.productName.trim(),
        quantity: item.quantity,
        unitPriceBrl: item.unitPriceBrl,
      })),
      input.freightBrl,
      input.exchangeRate,
      DEFAULT_APP_SETTINGS
    );

    // Rename unreferenced old product in-place when user fixed a typo
    const newNormNames = new Set(allocation.items.map((i) => normalizeProductName(i.productName)));
    for (let idx = 0; idx < allocation.items.length; idx++) {
      const newItem = allocation.items[idx];
      const newNorm = normalizeProductName(newItem.productName);
      if (productsByNorm.has(newNorm)) continue;

      const candidateOld = oldItems[idx];
      if (!candidateOld) continue;
      const oldProd = productsById.get(candidateOld.product_id);
      if (!oldProd || newNormNames.has(oldProd.normalizedName)) continue;

      const [{ count: otherPurchases }, { count: relatedSales }] = await Promise.all([
        this.client
          .from('purchase_items')
          .select('id', { count: 'exact', head: true })
          .eq('product_id', oldProd.id)
          .neq('purchase_order_id', orderId),
        this.client
          .from('sale_items')
          .select('id', { count: 'exact', head: true })
          .eq('product_id', oldProd.id),
      ]);

      if ((otherPurchases ?? 0) === 0 && (relatedSales ?? 0) === 0) {
        const cleanNewName = newItem.productName.trim();
        const { error: renameErr } = await this.client
          .from('products')
          .update({ name: cleanNewName, updated_at: new Date().toISOString() })
          .eq('id', oldProd.id);
        if (renameErr) throw new Error(renameErr.message);

        productsByNorm.delete(oldProd.normalizedName);
        const updatedProd = { ...oldProd, name: cleanNewName, normalizedName: newNorm };
        productsById.set(oldProd.id, updatedProd);
        productsByNorm.set(newNorm, updatedProd);
      }
    }

    const resolvedNewItems: Array<{
      productId: string;
      productName: string;
      quantity: number;
      unitPriceBrl: number;
      sharePercent: number;
      allocatedFreightBrl: number;
      realUnitCostPyg: number;
    }> = [];

    for (const calcItem of allocation.items) {
      const cleanName = calcItem.productName.trim();
      const normName = normalizeProductName(cleanName);
      let prod = productsByNorm.get(normName);

      if (!prod) {
        const { data: created, error: createErr } = await this.client
          .from('products')
          .insert({
            name: cleanName,
            stock_qty: 0,
            real_unit_cost_pyg: calcItem.realUnitCostPyg,
            last_unit_cost_pyg: calcItem.realUnitCostPyg,
          })
          .select('id, name, normalized_name, stock_qty')
          .single();
        if (createErr) throw new Error(createErr.message);
        const row = created as {
          id: string;
          name: string;
          normalized_name: string;
          stock_qty: number;
        };
        prod = {
          id: row.id,
          name: row.name,
          normalizedName: row.normalized_name,
          stockQty: Number(row.stock_qty),
        };
        productsById.set(prod.id, prod);
        productsByNorm.set(prod.normalizedName, prod);
      }

      resolvedNewItems.push({
        productId: prod.id,
        productName: cleanName,
        quantity: calcItem.quantity,
        unitPriceBrl: calcItem.unitPriceBrl,
        sharePercent: calcItem.sharePercent,
        allocatedFreightBrl: calcItem.allocatedFreightBrl,
        realUnitCostPyg: calcItem.realUnitCostPyg,
      });
    }

    const oldQtyByProd = new Map<string, number>();
    for (const item of oldItems) {
      oldQtyByProd.set(item.product_id, (oldQtyByProd.get(item.product_id) ?? 0) + item.quantity);
    }
    const newQtyByProd = new Map<string, number>();
    for (const item of resolvedNewItems) {
      newQtyByProd.set(item.productId, (newQtyByProd.get(item.productId) ?? 0) + item.quantity);
    }

    const affectedIds = new Set<string>([...oldQtyByProd.keys(), ...newQtyByProd.keys()]);
    for (const prodId of affectedIds) {
      const prod = productsById.get(prodId);
      if (!prod) continue;
      const delta = (newQtyByProd.get(prodId) ?? 0) - (oldQtyByProd.get(prodId) ?? 0);
      if (prod.stockQty + delta < 0) {
        throw new Error(
          `Não é possível reduzir "${prod.name}" abaixo de ${Math.abs(delta)} un. pois parte já foi vendida.`
        );
      }
    }

    const { error: orderUpdateErr } = await this.client
      .from('purchase_orders')
      .update({
        purchase_date: input.purchaseDate,
        exchange_rate: input.exchangeRate,
        freight_brl: input.freightBrl,
        merchandise_total_brl: allocation.merchandiseTotalBrl,
        total_cost_pyg: allocation.totalCostPyg,
        notes: input.notes?.trim() || null,
      })
      .eq('id', orderId);
    if (orderUpdateErr) throw new Error(orderUpdateErr.message);

    const { error: delItemsErr } = await this.client
      .from('purchase_items')
      .delete()
      .eq('purchase_order_id', orderId);
    if (delItemsErr) throw new Error(delItemsErr.message);

    const { error: insItemsErr } = await this.client.from('purchase_items').insert(
      resolvedNewItems.map((item) => ({
        purchase_order_id: orderId,
        product_id: item.productId,
        product_name: item.productName,
        quantity: item.quantity,
        unit_price_brl: item.unitPriceBrl,
        share_percent: item.sharePercent,
        allocated_freight_brl: item.allocatedFreightBrl,
        real_unit_cost_pyg: item.realUnitCostPyg,
      }))
    );
    if (insItemsErr) throw new Error(insItemsErr.message);

    const { data: existingCash } = await this.client
      .from('cash_movements')
      .select('id')
      .eq('purchase_order_id', orderId)
      .maybeSingle();

    const shouldDeduct = input.deductFromCash !== false && allocation.totalBrl > 0;
    if (shouldDeduct) {
      const cashPayload = {
        movement_date: input.purchaseDate,
        delta_brl: -allocation.totalBrl,
        delta_pyg: 0,
        exchange_rate: input.exchangeRate,
        description: input.notes?.trim() || 'Compra de mercadoria (R$)',
      };
      if (existingCash?.id) {
        const { error: updCashErr } = await this.client
          .from('cash_movements')
          .update(cashPayload)
          .eq('id', existingCash.id);
        if (updCashErr) throw new Error(updCashErr.message);
      } else {
        const { error: insCashErr } = await this.client.from('cash_movements').insert({
          ...cashPayload,
          movement_type: 'purchase_out',
          purchase_order_id: orderId,
        });
        if (insCashErr) throw new Error(insCashErr.message);
      }
    } else if (existingCash?.id) {
      const { error: delCashErr } = await this.client
        .from('cash_movements')
        .delete()
        .eq('id', existingCash.id);
      if (delCashErr) throw new Error(delCashErr.message);
    }

    for (const prodId of affectedIds) {
      const delta = (newQtyByProd.get(prodId) ?? 0) - (oldQtyByProd.get(prodId) ?? 0);
      const { error: recalcErr } = await this.client.rpc('recalculate_product_costs', {
        p_product_id: prodId,
        p_stock_delta: delta,
      });
      if (recalcErr) throw new Error(recalcErr.message);
    }

    await this.applyPurchaseProfitOverrides(input.items);

    for (const oldProdId of oldQtyByProd.keys()) {
      if (newQtyByProd.has(oldProdId)) continue;
      const [{ count: pCount }, { count: sCount }, { data: prodRow }] = await Promise.all([
        this.client
          .from('purchase_items')
          .select('id', { count: 'exact', head: true })
          .eq('product_id', oldProdId),
        this.client
          .from('sale_items')
          .select('id', { count: 'exact', head: true })
          .eq('product_id', oldProdId),
        this.client.from('products').select('stock_qty').eq('id', oldProdId).maybeSingle(),
      ]);
      if ((pCount ?? 0) === 0 && (sCount ?? 0) === 0 && (prodRow?.stock_qty ?? 0) === 0) {
        await this.client.from('products').delete().eq('id', oldProdId);
      }
    }
  }

  async createSale(input: CreateSaleInput): Promise<void> {
    const { error } = await this.client.rpc('record_sale', {
      p_sale_date: input.saleDate,
      p_sale_type: input.saleType,
      p_title: input.title ?? null,
      p_raffle_input_mode: input.raffleInputMode ?? null,
      p_raffle_numbers_qty: input.raffleNumbersQty ?? null,
      p_raffle_number_price_pyg: input.raffleNumberPricePyg ?? null,
      p_reference_retail_pyg: input.referenceRetailPyg,
      p_total_revenue_pyg: input.totalRevenuePyg,
      p_items: input.items.map((item) => ({
        product_id: item.productId,
        quantity: item.quantity,
        unit_reference_price_pyg: item.unitReferencePricePyg,
        unit_sold_price_pyg: item.unitSoldPricePyg ?? null,
      })),
      p_raffle_numbers_brl_qty: input.raffleNumbersBrlQty ?? null,
      p_raffle_number_price_brl: input.raffleNumberPriceBrl ?? null,
      p_exchange_rate: input.exchangeRate ?? null,
      p_received_pyg: input.receivedPyg,
      p_received_brl: input.receivedBrl,
    });

    if (error) {
      throw new Error(error.message);
    }
  }

  async deleteSale(saleId: string): Promise<void> {
    const { data: items, error: itemsErr } = await this.client
      .from('sale_items')
      .select('product_id, quantity')
      .eq('sale_id', saleId);

    if (itemsErr) {
      throw new Error(itemsErr.message);
    }

    const { error: deleteErr } = await this.client.from('sales').delete().eq('id', saleId);
    if (deleteErr) {
      throw new Error(deleteErr.message);
    }

    for (const item of items ?? []) {
      const { error: stockErr } = await this.client.rpc('restore_product_stock', {
        p_product_id: item.product_id,
        p_qty: Number(item.quantity),
      });
      if (stockErr) {
        throw new Error(stockErr.message);
      }
    }
  }

  async createCashExchange(input: CreateCashExchangeInput): Promise<void> {
    const { error } = await this.client.rpc('record_cash_exchange', {
      p_movement_date: input.movementDate,
      p_direction: input.direction,
      p_amount_pyg: Math.round(input.amountPyg),
      p_amount_brl: Number(input.amountBrl.toFixed(2)),
      p_description: input.description ?? null,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async createManualCashMovement(input: CreateManualCashMovementInput): Promise<void> {
    const { error } = await this.client.rpc('record_manual_cash_movement', {
      p_movement_date: input.movementDate,
      p_movement_type: input.movementType,
      p_currency: input.currency,
      p_amount: input.amount,
      p_description: input.description,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async deleteCashMovement(movementId: string): Promise<void> {
    const { error } = await this.client
      .from('cash_movements')
      .delete()
      .eq('id', movementId)
      .in('movement_type', ['exchange', 'manual_in', 'manual_out']);
    if (error) {
      throw new Error(error.message);
    }
  }

  async createCreditAccount(input: CreateCreditAccountInput): Promise<void> {
    const { error } = await this.client.rpc('record_credit_account', {
      p_customer_name: input.customerName.trim(),
      p_customer_phone: input.customerPhone ?? null,
      p_description: input.description.trim(),
      p_sale_date: input.saleDate,
      p_currency: input.currency,
      p_exchange_rate: input.exchangeRate ?? null,
      p_total_amount: input.totalAmount,
      p_down_payment: input.downPayment,
      p_installments_count: input.installmentsCount,
      p_first_due_date: input.firstDueDate,
      p_interval_days: input.intervalDays,
      p_alert_days_before: input.alertDaysBefore,
      p_notes: input.notes ?? null,
      p_items: (input.items ?? []).map((item) => ({
        product_id: item.productId,
        quantity: item.quantity,
      })),
      p_deduct_stock: Boolean(input.deductStock),
    });

    if (error) {
      throw new Error(error.message);
    }
  }

  async payCreditInstallment(
    installmentId: string,
    paidDate: string,
    addToCash: boolean = true
  ): Promise<void> {
    const { error } = await this.client.rpc('pay_credit_installment', {
      p_installment_id: installmentId,
      p_paid_date: paidDate,
      p_add_to_cash: addToCash,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  async unpayCreditInstallment(installmentId: string): Promise<void> {
    const { data: inst, error: fetchErr } = await this.client
      .from('credit_installments')
      .select('cash_movement_id')
      .eq('id', installmentId)
      .maybeSingle();

    if (fetchErr) {
      throw new Error(fetchErr.message);
    }

    const { error: updateErr } = await this.client
      .from('credit_installments')
      .update({ status: 'pending', paid_at: null, cash_movement_id: null })
      .eq('id', installmentId);

    if (updateErr) {
      throw new Error(updateErr.message);
    }

    if (inst?.cash_movement_id) {
      const { error: cashErr } = await this.client
        .from('cash_movements')
        .delete()
        .eq('id', inst.cash_movement_id);
      if (cashErr) {
        throw new Error(cashErr.message);
      }
    }
  }

  async deleteCreditAccount(accountId: string): Promise<void> {
    const { data: installments, error: fetchErr } = await this.client
      .from('credit_installments')
      .select('cash_movement_id')
      .eq('credit_account_id', accountId);

    if (fetchErr) {
      throw new Error(fetchErr.message);
    }

    const cashIds = (installments ?? [])
      .map((i) => i.cash_movement_id as string | null)
      .filter((id): id is string => Boolean(id));

    const { error: deleteErr } = await this.client
      .from('credit_accounts')
      .delete()
      .eq('id', accountId);

    if (deleteErr) {
      throw new Error(deleteErr.message);
    }

    if (cashIds.length > 0) {
      const { error: cashErr } = await this.client
        .from('cash_movements')
        .delete()
        .in('id', cashIds);
      if (cashErr) {
        throw new Error(cashErr.message);
      }
    }
  }

  async createSavedQuote(input: CreateSavedQuoteInput): Promise<void> {
    const user = await this.getCurrentUser();
    const { error } = await this.client.from('saved_quotes').insert({
      customer_name: input.customerName?.trim() || null,
      quote_date: input.quoteDate,
      exchange_rate:
        input.exchangeRate != null && input.exchangeRate > 0 ? input.exchangeRate : null,
      total_cost_pyg: Math.round(input.totalCostPyg),
      total_price_pyg: Math.round(input.totalPricePyg),
      items: input.items,
      notes: input.notes?.trim() || null,
      created_by: user?.id ?? null,
    });

    if (error) {
      throw new Error(error.message);
    }
  }

  async deleteSavedQuote(quoteId: string): Promise<void> {
    const { error } = await this.client.from('saved_quotes').delete().eq('id', quoteId);
    if (error) {
      throw new Error(error.message);
    }
  }

  async uploadProductImage(productId: string, file: File): Promise<ProductImage> {
    const { data: existingRows, error: listErr } = await this.client
      .from('product_images')
      .select('id, sort_order')
      .eq('product_id', productId)
      .order('sort_order', { ascending: true });

    if (listErr) {
      throw new Error(listErr.message);
    }

    const currentImages = existingRows ?? [];
    if (currentImages.length >= MAX_PRODUCT_IMAGES) {
      throw new Error(`Limite máximo de ${MAX_PRODUCT_IMAGES} fotos por produto atingido.`);
    }

    const compressed = await compressImageFile(file);
    const storagePath = `${productId}/${makeUuid()}.${compressed.extension}`;

    const { error: uploadErr } = await this.client.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .upload(storagePath, compressed.blob, {
        contentType: compressed.contentType,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(uploadErr.message);
    }

    const usedOrders = new Set(currentImages.map((row) => Number(row.sort_order)));
    let nextOrder = 0;
    while (usedOrders.has(nextOrder) && nextOrder < MAX_PRODUCT_IMAGES) {
      nextOrder += 1;
    }

    const user = await this.getCurrentUser();
    const { data: inserted, error: insertErr } = await this.client
      .from('product_images')
      .insert({
        product_id: productId,
        storage_path: storagePath,
        sort_order: nextOrder,
        created_by: user?.id ?? null,
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      await this.client.storage.from(PRODUCT_IMAGES_BUCKET).remove([storagePath]);
      throw new Error(insertErr?.message ?? 'Erro ao salvar registro da foto.');
    }

    const row = inserted as RawProductImageRow;
    const { data: urlData } = this.client.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .getPublicUrl(row.storage_path);

    return {
      id: row.id,
      productId: row.product_id,
      storagePath: row.storage_path,
      url: urlData.publicUrl,
      sortOrder: Number(row.sort_order),
      createdAt: row.created_at,
    };
  }

  async deleteProductImage(productId: string, imageId: string): Promise<void> {
    const { data: targetRow, error: fetchErr } = await this.client
      .from('product_images')
      .select('id, storage_path')
      .eq('id', imageId)
      .eq('product_id', productId)
      .maybeSingle();

    if (fetchErr) {
      throw new Error(fetchErr.message);
    }
    if (!targetRow) {
      throw new Error('Foto não encontrada.');
    }

    const { error: deleteErr } = await this.client
      .from('product_images')
      .delete()
      .eq('id', imageId)
      .eq('product_id', productId);

    if (deleteErr) {
      throw new Error(deleteErr.message);
    }

    await this.client.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .remove([(targetRow as { storage_path: string }).storage_path]);

    const { data: remainingRows } = await this.client
      .from('product_images')
      .select('id, sort_order')
      .eq('product_id', productId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (remainingRows && remainingRows.length > 0) {
      await Promise.all(
        remainingRows.map((row, idx) =>
          Number(row.sort_order) !== idx
            ? this.client.from('product_images').update({ sort_order: idx }).eq('id', row.id)
            : Promise.resolve()
        )
      );
    }
  }

  async setPrimaryProductImage(productId: string, imageId: string): Promise<void> {
    const { data: rows, error: listErr } = await this.client
      .from('product_images')
      .select('id, sort_order')
      .eq('product_id', productId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (listErr) {
      throw new Error(listErr.message);
    }
    if (!rows || !rows.some((r) => r.id === imageId)) {
      throw new Error('Foto não encontrada para definir como capa.');
    }

    const orderedIds = [
      imageId,
      ...rows.filter((r) => r.id !== imageId).map((r) => r.id as string),
    ];

    await Promise.all(
      orderedIds.map((id, idx) =>
        this.client.from('product_images').update({ sort_order: idx }).eq('id', id)
      )
    );
  }

  async updateProductDefaultProfit(productId: string, profitPercent: number | null): Promise<void> {
    if (profitPercent !== null && (!Number.isFinite(profitPercent) || profitPercent < 0 || profitPercent >= 1000)) {
      throw new Error('Porcentagem de lucro inválida.');
    }

    const cleanValue = profitPercent === null ? null : Number(profitPercent.toFixed(2));
    const { error } = await this.client
      .from('products')
      .update({
        default_profit_percent: cleanValue,
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId);

    if (error) {
      throw new Error(error.message);
    }
  }

  async renameProduct(productId: string, nextName: string): Promise<void> {
    const cleanName = nextName.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      throw new Error('Informe um nome válido para o produto.');
    }

    const norm = normalizeProductName(cleanName);
    const { data: conflict, error: checkErr } = await this.client
      .from('products')
      .select('id')
      .eq('normalized_name', norm)
      .neq('id', productId)
      .maybeSingle();

    if (checkErr) {
      throw new Error(checkErr.message);
    }
    if (conflict) {
      throw new Error('Já existe outro produto cadastrado com esse nome.');
    }

    const now = new Date().toISOString();
    const { error: prodErr } = await this.client
      .from('products')
      .update({ name: cleanName, updated_at: now })
      .eq('id', productId);
    if (prodErr) {
      throw new Error(prodErr.message);
    }

    const [{ error: piErr }, { error: siErr }] = await Promise.all([
      this.client
        .from('purchase_items')
        .update({ product_name: cleanName })
        .eq('product_id', productId),
      this.client
        .from('sale_items')
        .update({ product_name: cleanName })
        .eq('product_id', productId),
    ]);

    if (piErr) throw new Error(piErr.message);
    if (siErr) throw new Error(siErr.message);
  }
}
