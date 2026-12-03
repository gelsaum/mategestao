import type { SupabaseClient, User } from '@supabase/supabase-js';
import { DEFAULT_APP_SETTINGS } from '../domain/pricing';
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
  CreditAccount,
  CreditInstallmentStatus,
  PricingCostBasis,
  PricingMode,
  Product,
  PurchaseOrder,
  RaffleInputMode,
  RoundingStep,
  Sale,
  SaleType,
} from '../types/domain';
import type { DataRepository } from './repository';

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
    const [settingsRes, productsRes, ordersRes, salesRes, cashRes, creditRes] = await Promise.all([
      this.client.from('app_settings').select('*').eq('id', 1).maybeSingle(),
      this.client.from('products').select('*').order('name', { ascending: true }),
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
    ]);

    if (settingsRes.error) throw new Error(settingsRes.error.message);
    if (productsRes.error) throw new Error(productsRes.error.message);
    if (ordersRes.error) throw new Error(ordersRes.error.message);
    if (salesRes.error) throw new Error(salesRes.error.message);
    if (cashRes.error) throw new Error(cashRes.error.message);
    if (creditRes.error) throw new Error(creditRes.error.message);

    const rawSettings = settingsRes.data as RawSettingsRow | null;
    const settings: AppSettings = rawSettings
      ? {
          profitPercent: Number(rawSettings.profit_percent),
          pricingMode: (rawSettings.pricing_mode === 'margin' ? 'margin' : 'markup') as PricingMode,
          roundingStep: ([1, 1000, 5000].includes(Number(rawSettings.rounding_step))
            ? Number(rawSettings.rounding_step)
            : 5000) as RoundingStep,
          costBasis: (rawSettings.cost_basis === 'average' ? 'average' : 'replacement') as PricingCostBasis,
          updatedAt: rawSettings.updated_at,
        }
      : { ...DEFAULT_APP_SETTINGS };

    const products: Product[] = ((productsRes.data ?? []) as RawProductRow[]).map((row) => {
      const avgCost = Number(row.real_unit_cost_pyg);
      const rawLast = row.last_unit_cost_pyg != null ? Number(row.last_unit_cost_pyg) : 0;
      return {
        id: row.id,
        name: row.name,
        normalizedName: row.normalized_name,
        stockQty: Number(row.stock_qty),
        realUnitCostPyg: avgCost,
        lastUnitCostPyg: rawLast > 0 ? rawLast : avgCost,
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

    return { settings, products, purchaseOrders, sales, cashMovements, creditAccounts };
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
}
