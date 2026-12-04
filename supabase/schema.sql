-- MateGestão — Schema Completo do Supabase (2 usuários compartilhando a mesma base)
-- Execute este script no SQL Editor do seu projeto Supabase (seguro para rodar em banco novo ou existente).

create extension if not exists pgcrypto;

-- 1. Configurações globais de precificação (singleton id = 1)
create table if not exists public.app_settings (
  id smallint primary key default 1 check (id = 1),
  profit_percent numeric(6,2) not null default 40.00 check (profit_percent >= 0 and profit_percent < 1000),
  pricing_mode text not null default 'markup' check (pricing_mode in ('markup', 'margin')),
  rounding_step integer not null default 5000 check (rounding_step in (1, 1000, 5000)),
  cost_basis text not null default 'replacement' check (cost_basis in ('replacement', 'average')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.app_settings add column if not exists cost_basis text not null default 'replacement';

insert into public.app_settings (id, profit_percent, pricing_mode, rounding_step, cost_basis)
values (1, 40.00, 'markup', 5000, 'replacement')
on conflict (id) do nothing;

-- 2. Produtos / Estoque
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  normalized_name text generated always as (lower(trim(name))) stored,
  stock_qty integer not null default 0 check (stock_qty >= 0),
  real_unit_cost_pyg bigint not null default 0 check (real_unit_cost_pyg >= 0),
  last_unit_cost_pyg bigint not null default 0 check (last_unit_cost_pyg >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists last_unit_cost_pyg bigint not null default 0;

create unique index if not exists products_normalized_name_uidx
  on public.products (normalized_name);

-- 3. Pedidos de Compra (R$ -> Gs.)
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  purchase_date date not null default current_date,
  exchange_rate numeric(12,4) not null check (exchange_rate > 0),
  freight_brl numeric(12,2) not null default 0 check (freight_brl >= 0),
  merchandise_total_brl numeric(12,2) not null default 0 check (merchandise_total_brl >= 0),
  total_cost_pyg bigint not null default 0 check (total_cost_pyg >= 0),
  notes text,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

-- 4. Itens do Pedido de Compra
create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_brl numeric(12,2) not null check (unit_price_brl >= 0),
  share_percent numeric(8,4) not null check (share_percent >= 0),
  allocated_freight_brl numeric(12,2) not null check (allocated_freight_brl >= 0),
  real_unit_cost_pyg bigint not null check (real_unit_cost_pyg >= 0),
  created_at timestamptz not null default now()
);

-- 5. Vendas Avulsas e Kits / Sorteios (suporte a dupla moeda R$ + Gs.)
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  sale_date date not null default current_date,
  sale_type text not null check (sale_type in ('single', 'raffle')),
  title text,
  raffle_input_mode text check (raffle_input_mode in ('direct', 'numbers') or raffle_input_mode is null),
  raffle_numbers_qty integer check (raffle_numbers_qty is null or raffle_numbers_qty >= 0),
  raffle_number_price_pyg bigint check (raffle_number_price_pyg is null or raffle_number_price_pyg >= 0),
  raffle_numbers_brl_qty integer check (raffle_numbers_brl_qty is null or raffle_numbers_brl_qty >= 0),
  raffle_number_price_brl numeric(12,2) check (raffle_number_price_brl is null or raffle_number_price_brl >= 0),
  exchange_rate numeric(12,4),
  received_pyg bigint not null default 0 check (received_pyg >= 0),
  received_brl numeric(12,2) not null default 0 check (received_brl >= 0),
  reference_retail_pyg bigint not null default 0 check (reference_retail_pyg >= 0),
  total_cost_pyg bigint not null default 0 check (total_cost_pyg >= 0),
  total_revenue_pyg bigint not null default 0 check (total_revenue_pyg >= 0),
  real_profit_pyg bigint not null default 0,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

-- Migração segura para bancos já existentes
alter table public.sales add column if not exists raffle_numbers_brl_qty integer;
alter table public.sales add column if not exists raffle_number_price_brl numeric(12,2);
alter table public.sales add column if not exists exchange_rate numeric(12,4);
alter table public.sales add column if not exists received_pyg bigint not null default 0;
alter table public.sales add column if not exists received_brl numeric(12,2) not null default 0;

-- 6. Itens de Venda / Sorteio (baixa individual)
create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_cost_pyg bigint not null check (unit_cost_pyg >= 0),
  unit_reference_price_pyg bigint not null check (unit_reference_price_pyg >= 0),
  unit_sold_price_pyg bigint,
  created_at timestamptz not null default now()
);

-- 7. Movimentações de Caixa (Real e Guarani + Conversões)
create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  movement_date date not null default current_date,
  movement_type text not null check (movement_type in ('sale_in', 'purchase_out', 'exchange', 'manual_in', 'manual_out')),
  delta_brl numeric(12,2) not null default 0,
  delta_pyg bigint not null default 0,
  exchange_rate numeric(12,4),
  description text not null,
  sale_id uuid references public.sales(id) on delete cascade,
  purchase_order_id uuid references public.purchase_orders(id) on delete cascade,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

-- Índices para performance
create index if not exists purchase_items_order_idx on public.purchase_items (purchase_order_id);
create index if not exists sale_items_sale_idx on public.sale_items (sale_id);
create index if not exists purchase_orders_date_idx on public.purchase_orders (purchase_date desc, created_at desc);
create index if not exists sales_date_idx on public.sales (sale_date desc, created_at desc);
create index if not exists cash_movements_date_idx on public.cash_movements (movement_date desc, created_at desc);

-- Habilitar Row Level Security (RLS) em todas as tabelas
alter table public.app_settings enable row level security;
alter table public.products enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_items enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.cash_movements enable row level security;

-- Políticas padrão: os 2 usuários autenticados compartilham a mesma base
drop policy if exists "authenticated_all_app_settings" on public.app_settings;
create policy "authenticated_all_app_settings"
  on public.app_settings for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_products" on public.products;
create policy "authenticated_all_products"
  on public.products for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_purchase_orders" on public.purchase_orders;
create policy "authenticated_all_purchase_orders"
  on public.purchase_orders for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_purchase_items" on public.purchase_items;
create policy "authenticated_all_purchase_items"
  on public.purchase_items for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_sales" on public.sales;
create policy "authenticated_all_sales"
  on public.sales for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_sale_items" on public.sale_items;
create policy "authenticated_all_sale_items"
  on public.sale_items for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_cash_movements" on public.cash_movements;
create policy "authenticated_all_cash_movements"
  on public.cash_movements for all to authenticated
  using (true) with check (true);

-- RPC Atômico: Registrar Pedido de Compra + Rateio de Frete + Autocadastro + Entrada no Estoque + Baixa opcional no Caixa R$
create or replace function public.record_purchase_order(
  p_purchase_date date,
  p_exchange_rate numeric,
  p_freight_brl numeric,
  p_notes text,
  p_items jsonb,
  p_deduct_from_cash boolean default true
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order_id uuid;
  v_item jsonb;
  v_product_name text;
  v_qty integer;
  v_unit_price_brl numeric(12,2);
  v_merchandise_total_brl numeric(12,2) := 0;
  v_total_qty integer := 0;
  v_line_subtotal_brl numeric(12,2);
  v_share_ratio numeric;
  v_allocated_freight_brl numeric(12,2);
  v_real_unit_cost_brl numeric;
  v_real_unit_cost_pyg bigint;
  v_product_id uuid;
  v_existing_stock integer;
  v_existing_cost bigint;
  v_new_cost_pyg bigint;
  v_total_brl numeric(12,2);
begin
  if p_exchange_rate is null or p_exchange_rate <= 0 then
    raise exception 'Cotação do Real deve ser maior que zero.';
  end if;

  if p_freight_brl is null or p_freight_brl < 0 then
    raise exception 'Frete não pode ser negativo.';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Adicione ao menos um item ao pedido.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_name := trim(coalesce(v_item ->> 'product_name', ''));
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    v_unit_price_brl := coalesce((v_item ->> 'unit_price_brl')::numeric(12,2), 0);

    if v_product_name = '' or v_qty <= 0 or v_unit_price_brl < 0 then
      raise exception 'Item inválido no pedido de compra.';
    end if;

    v_merchandise_total_brl := v_merchandise_total_brl + round((v_qty * v_unit_price_brl)::numeric, 2);
    v_total_qty := v_total_qty + v_qty;
  end loop;

  v_total_brl := v_merchandise_total_brl + p_freight_brl;

  insert into public.purchase_orders (
    purchase_date,
    exchange_rate,
    freight_brl,
    merchandise_total_brl,
    total_cost_pyg,
    notes,
    created_by
  )
  values (
    coalesce(p_purchase_date, current_date),
    p_exchange_rate,
    p_freight_brl,
    v_merchandise_total_brl,
    round(v_total_brl * p_exchange_rate)::bigint,
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_name := trim(v_item ->> 'product_name');
    v_qty := (v_item ->> 'quantity')::integer;
    v_unit_price_brl := (v_item ->> 'unit_price_brl')::numeric(12,2);
    v_line_subtotal_brl := round((v_qty * v_unit_price_brl)::numeric, 2);

    if v_merchandise_total_brl > 0 then
      v_share_ratio := v_line_subtotal_brl / v_merchandise_total_brl;
    elsif v_total_qty > 0 then
      v_share_ratio := v_qty::numeric / v_total_qty;
    else
      v_share_ratio := 0;
    end if;

    v_allocated_freight_brl := round((p_freight_brl * v_share_ratio)::numeric, 2);
    v_real_unit_cost_brl := (v_line_subtotal_brl + v_allocated_freight_brl) / v_qty;
    v_real_unit_cost_pyg := round(v_real_unit_cost_brl * p_exchange_rate)::bigint;

    select id, stock_qty, real_unit_cost_pyg
      into v_product_id, v_existing_stock, v_existing_cost
      from public.products
      where normalized_name = lower(trim(v_product_name))
      for update;

    if v_product_id is null then
      insert into public.products (name, stock_qty, real_unit_cost_pyg, last_unit_cost_pyg)
      values (v_product_name, v_qty, v_real_unit_cost_pyg, v_real_unit_cost_pyg)
      returning id into v_product_id;
    else
      if v_existing_stock <= 0 then
        v_new_cost_pyg := v_real_unit_cost_pyg;
      else
        v_new_cost_pyg := round(
          ((v_existing_stock::numeric * v_existing_cost) + (v_qty::numeric * v_real_unit_cost_pyg))
          / (v_existing_stock + v_qty)
        )::bigint;
      end if;

      update public.products
      set stock_qty = stock_qty + v_qty,
          real_unit_cost_pyg = v_new_cost_pyg,
          last_unit_cost_pyg = v_real_unit_cost_pyg,
          updated_at = now()
      where id = v_product_id;
    end if;

    insert into public.purchase_items (
      purchase_order_id,
      product_id,
      product_name,
      quantity,
      unit_price_brl,
      share_percent,
      allocated_freight_brl,
      real_unit_cost_pyg
    )
    values (
      v_order_id,
      v_product_id,
      v_product_name,
      v_qty,
      v_unit_price_brl,
      round((v_share_ratio * 100)::numeric, 4),
      v_allocated_freight_brl,
      v_real_unit_cost_pyg
    );
  end loop;

  if coalesce(p_deduct_from_cash, true) and v_total_brl > 0 then
    insert into public.cash_movements (
      movement_date,
      movement_type,
      delta_brl,
      delta_pyg,
      exchange_rate,
      description,
      purchase_order_id,
      created_by
    )
    values (
      coalesce(p_purchase_date, current_date),
      'purchase_out',
      -v_total_brl,
      0,
      p_exchange_rate,
      coalesce(nullif(trim(coalesce(p_notes, '')), ''), 'Compra de mercadoria (R$)'),
      v_order_id,
      auth.uid()
    );
  end if;

  return v_order_id;
end;
$$;

-- RPC Atômico: Registrar Venda Avulsa ou Kit/Sorteio (R$ + Gs.) com baixa no estoque e entrada no Caixa
create or replace function public.record_sale(
  p_sale_date date,
  p_sale_type text,
  p_title text,
  p_raffle_input_mode text,
  p_raffle_numbers_qty integer,
  p_raffle_number_price_pyg bigint,
  p_reference_retail_pyg bigint,
  p_total_revenue_pyg bigint,
  p_items jsonb,
  p_raffle_numbers_brl_qty integer default null,
  p_raffle_number_price_brl numeric default null,
  p_exchange_rate numeric default null,
  p_received_pyg bigint default 0,
  p_received_brl numeric default 0
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty integer;
  v_unit_ref_pyg bigint;
  v_unit_sold_pyg bigint;
  v_product_name text;
  v_stock_qty integer;
  v_unit_cost_pyg bigint;
  v_total_cost_pyg bigint := 0;
  v_clean_title text;
begin
  if p_sale_type not in ('single', 'raffle') then
    raise exception 'Tipo de venda inválido.';
  end if;

  if p_total_revenue_pyg is null or p_total_revenue_pyg < 0 then
    raise exception 'Valor total da venda não pode ser negativo.';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Selecione ao menos um item do estoque.';
  end if;

  v_clean_title := nullif(trim(coalesce(p_title, '')), '');

  insert into public.sales (
    sale_date,
    sale_type,
    title,
    raffle_input_mode,
    raffle_numbers_qty,
    raffle_number_price_pyg,
    raffle_numbers_brl_qty,
    raffle_number_price_brl,
    exchange_rate,
    received_pyg,
    received_brl,
    reference_retail_pyg,
    total_cost_pyg,
    total_revenue_pyg,
    real_profit_pyg,
    created_by
  )
  values (
    coalesce(p_sale_date, current_date),
    p_sale_type,
    v_clean_title,
    p_raffle_input_mode,
    p_raffle_numbers_qty,
    p_raffle_number_price_pyg,
    p_raffle_numbers_brl_qty,
    p_raffle_number_price_brl,
    p_exchange_rate,
    coalesce(p_received_pyg, 0),
    coalesce(p_received_brl, 0),
    coalesce(p_reference_retail_pyg, 0),
    0,
    p_total_revenue_pyg,
    0,
    auth.uid()
  )
  returning id into v_sale_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
    v_unit_ref_pyg := coalesce((v_item ->> 'unit_reference_price_pyg')::bigint, 0);
    v_unit_sold_pyg := case
      when v_item ->> 'unit_sold_price_pyg' is null or v_item ->> 'unit_sold_price_pyg' = '' then null
      else (v_item ->> 'unit_sold_price_pyg')::bigint
    end;

    if v_qty <= 0 then
      raise exception 'Quantidade vendida deve ser maior que zero.';
    end if;

    select name, stock_qty, real_unit_cost_pyg
      into v_product_name, v_stock_qty, v_unit_cost_pyg
      from public.products
      where id = v_product_id
      for update;

    if v_product_name is null then
      raise exception 'Produto não encontrado no estoque.';
    end if;

    if v_stock_qty < v_qty then
      raise exception 'Estoque insuficiente para "%": disponível %, solicitado %.', v_product_name, v_stock_qty, v_qty;
    end if;

    update public.products
    set stock_qty = stock_qty - v_qty,
        updated_at = now()
    where id = v_product_id;

    v_total_cost_pyg := v_total_cost_pyg + (v_unit_cost_pyg * v_qty);

    insert into public.sale_items (
      sale_id,
      product_id,
      product_name,
      quantity,
      unit_cost_pyg,
      unit_reference_price_pyg,
      unit_sold_price_pyg
    )
    values (
      v_sale_id,
      v_product_id,
      v_product_name,
      v_qty,
      v_unit_cost_pyg,
      v_unit_ref_pyg,
      v_unit_sold_pyg
    );
  end loop;

  update public.sales
  set total_cost_pyg = v_total_cost_pyg,
      real_profit_pyg = p_total_revenue_pyg - v_total_cost_pyg
  where id = v_sale_id;

  if coalesce(p_received_pyg, 0) > 0 or coalesce(p_received_brl, 0) > 0 then
    insert into public.cash_movements (
      movement_date,
      movement_type,
      delta_brl,
      delta_pyg,
      exchange_rate,
      description,
      sale_id,
      created_by
    )
    values (
      coalesce(p_sale_date, current_date),
      'sale_in',
      coalesce(p_received_brl, 0),
      coalesce(p_received_pyg, 0),
      p_exchange_rate,
      coalesce(v_clean_title, case when p_sale_type = 'raffle' then 'Kit / Sorteio' else 'Venda avulsa' end),
      v_sale_id,
      auth.uid()
    );
  end if;

  return v_sale_id;
end;
$$;

-- RPC Atômico: Cancelar Venda/Sorteio e estornar estoque (+ remove movimento do Caixa via cascade)
create or replace function public.delete_sale_and_restore_stock(
  p_sale_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_item record;
begin
  if not exists (select 1 from public.sales where id = p_sale_id) then
    raise exception 'Venda ou sorteio não encontrado.';
  end if;

  for v_item in
    select product_id, quantity
    from public.sale_items
    where sale_id = p_sale_id
  loop
    update public.products
    set stock_qty = stock_qty + v_item.quantity,
        updated_at = now()
    where id = v_item.product_id;
  end loop;

  delete from public.sales where id = p_sale_id;
end;
$$;

-- RPC: Conversão/Transferência no Caixa (Gs. <-> R$) salvando a cotação efetiva
create or replace function public.record_cash_exchange(
  p_movement_date date,
  p_direction text,
  p_amount_pyg bigint,
  p_amount_brl numeric,
  p_description text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_rate numeric(12,4);
  v_delta_brl numeric(12,2);
  v_delta_pyg bigint;
  v_desc text;
begin
  if p_direction not in ('pyg_to_brl', 'brl_to_pyg') then
    raise exception 'Direção de conversão inválida.';
  end if;

  if p_amount_pyg is null or p_amount_pyg <= 0 or p_amount_brl is null or p_amount_brl <= 0 then
    raise exception 'Informe valores maiores que zero em Gs. e em R$.';
  end if;

  v_rate := round((p_amount_pyg::numeric / p_amount_brl), 4);

  if p_direction = 'pyg_to_brl' then
    v_delta_pyg := -p_amount_pyg;
    v_delta_brl := p_amount_brl;
    v_desc := coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Conversão Gs. → R$');
  else
    v_delta_pyg := p_amount_pyg;
    v_delta_brl := -p_amount_brl;
    v_desc := coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Conversão R$ → Gs.');
  end if;

  insert into public.cash_movements (
    movement_date,
    movement_type,
    delta_brl,
    delta_pyg,
    exchange_rate,
    description,
    created_by
  )
  values (
    coalesce(p_movement_date, current_date),
    'exchange',
    v_delta_brl,
    v_delta_pyg,
    v_rate,
    v_desc,
    auth.uid()
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- RPC: Lançamento manual no Caixa (aporte ou retirada em R$ ou Gs.)
create or replace function public.record_manual_cash_movement(
  p_movement_date date,
  p_movement_type text,
  p_currency text,
  p_amount numeric,
  p_description text
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_sign integer;
  v_delta_brl numeric(12,2) := 0;
  v_delta_pyg bigint := 0;
begin
  if p_movement_type not in ('manual_in', 'manual_out') then
    raise exception 'Tipo de movimentação manual inválido.';
  end if;

  if p_currency not in ('BRL', 'PYG') then
    raise exception 'Moeda inválida.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Valor deve ser maior que zero.';
  end if;

  v_sign := case when p_movement_type = 'manual_in' then 1 else -1 end;

  if p_currency = 'BRL' then
    v_delta_brl := round((p_amount * v_sign)::numeric, 2);
  else
    v_delta_pyg := round(p_amount)::bigint * v_sign;
  end if;

  insert into public.cash_movements (
    movement_date,
    movement_type,
    delta_brl,
    delta_pyg,
    description,
    created_by
  )
  values (
    coalesce(p_movement_date, current_date),
    p_movement_type,
    v_delta_brl,
    v_delta_pyg,
    coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Movimento manual'),
    auth.uid()
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- 8. Contas a Receber / Crédito & Parcelamentos
create table if not exists public.credit_accounts (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(trim(customer_name)) > 0),
  customer_phone text,
  description text not null,
  sale_date date not null default current_date,
  currency text not null default 'PYG' check (currency in ('BRL', 'PYG')),
  exchange_rate numeric(12,4),
  total_amount numeric(14,2) not null check (total_amount > 0),
  down_payment numeric(14,2) not null default 0 check (down_payment >= 0),
  installments_count integer not null check (installments_count >= 1),
  alert_days_before integer not null default 3 check (alert_days_before >= 0),
  total_cost_pyg bigint not null default 0 check (total_cost_pyg >= 0),
  notes text,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

-- 9. Parcelas do Crédito
create table if not exists public.credit_installments (
  id uuid primary key default gen_random_uuid(),
  credit_account_id uuid not null references public.credit_accounts(id) on delete cascade,
  installment_number integer not null check (installment_number >= 1),
  due_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  paid_at date,
  cash_movement_id uuid references public.cash_movements(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists credit_accounts_date_idx on public.credit_accounts (sale_date desc, created_at desc);
create index if not exists credit_installments_due_idx on public.credit_installments (status, due_date asc);
create index if not exists credit_installments_account_idx on public.credit_installments (credit_account_id, installment_number asc);

alter table public.credit_accounts enable row level security;
alter table public.credit_installments enable row level security;

drop policy if exists "authenticated_all_credit_accounts" on public.credit_accounts;
create policy "authenticated_all_credit_accounts"
  on public.credit_accounts for all to authenticated
  using (true) with check (true);

drop policy if exists "authenticated_all_credit_installments" on public.credit_installments;
create policy "authenticated_all_credit_installments"
  on public.credit_installments for all to authenticated
  using (true) with check (true);

-- RPC: Registrar venda parcelada / crédito com baixa opcional de estoque e entrada no Caixa
create or replace function public.record_credit_account(
  p_customer_name text,
  p_customer_phone text,
  p_description text,
  p_sale_date date,
  p_currency text,
  p_exchange_rate numeric,
  p_total_amount numeric,
  p_down_payment numeric,
  p_installments_count integer,
  p_first_due_date date,
  p_interval_days integer,
  p_alert_days_before integer,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb,
  p_deduct_stock boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_account_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_qty integer;
  v_product_name text;
  v_stock_qty integer;
  v_unit_cost_pyg bigint;
  v_total_cost_pyg bigint := 0;
  v_financed numeric(14,2);
  v_i integer;
  v_base numeric(14,2);
  v_remainder numeric(14,2);
  v_amount numeric(14,2);
  v_due date;
  v_interval integer;
begin
  if trim(coalesce(p_customer_name, '')) = '' then
    raise exception 'Informe o nome do cliente.';
  end if;
  if p_currency not in ('BRL', 'PYG') then
    raise exception 'Moeda inválida.';
  end if;
  if p_total_amount is null or p_total_amount <= 0 then
    raise exception 'Valor total deve ser maior que zero.';
  end if;
  if p_down_payment is null or p_down_payment < 0 or p_down_payment >= p_total_amount then
    raise exception 'A entrada deve ser menor que o valor total.';
  end if;
  if p_installments_count is null or p_installments_count < 1 then
    raise exception 'Informe ao menos 1 parcela.';
  end if;

  if p_items is not null and jsonb_array_length(p_items) > 0 then
    for v_item in select * from jsonb_array_elements(p_items)
    loop
      v_product_id := (v_item ->> 'product_id')::uuid;
      v_qty := coalesce((v_item ->> 'quantity')::integer, 0);
      if v_qty <= 0 then
        raise exception 'Quantidade inválida.';
      end if;

      select name, stock_qty, real_unit_cost_pyg
        into v_product_name, v_stock_qty, v_unit_cost_pyg
        from public.products
        where id = v_product_id
        for update;

      if v_product_name is null then
        raise exception 'Produto não encontrado.';
      end if;

      if coalesce(p_deduct_stock, false) then
        if v_stock_qty < v_qty then
          raise exception 'Estoque insuficiente para "%": disponível %, solicitado %.', v_product_name, v_stock_qty, v_qty;
        end if;
        update public.products
        set stock_qty = stock_qty - v_qty,
            updated_at = now()
        where id = v_product_id;
      end if;

      v_total_cost_pyg := v_total_cost_pyg + (v_unit_cost_pyg * v_qty);
    end loop;
  end if;

  insert into public.credit_accounts (
    customer_name,
    customer_phone,
    description,
    sale_date,
    currency,
    exchange_rate,
    total_amount,
    down_payment,
    installments_count,
    alert_days_before,
    total_cost_pyg,
    notes,
    created_by
  )
  values (
    trim(p_customer_name),
    nullif(trim(coalesce(p_customer_phone, '')), ''),
    coalesce(nullif(trim(coalesce(p_description, '')), ''), 'Venda parcelada'),
    coalesce(p_sale_date, current_date),
    p_currency,
    p_exchange_rate,
    p_total_amount,
    p_down_payment,
    p_installments_count,
    greatest(0, coalesce(p_alert_days_before, 3)),
    v_total_cost_pyg,
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  )
  returning id into v_account_id;

  if p_down_payment > 0 then
    insert into public.cash_movements (
      movement_date,
      movement_type,
      delta_brl,
      delta_pyg,
      exchange_rate,
      description,
      created_by
    )
    values (
      coalesce(p_sale_date, current_date),
      'sale_in',
      case when p_currency = 'BRL' then p_down_payment else 0 end,
      case when p_currency = 'PYG' then round(p_down_payment)::bigint else 0 end,
      p_exchange_rate,
      'Entrada crédito: ' || trim(p_customer_name),
      auth.uid()
    );
  end if;

  v_financed := p_total_amount - p_down_payment;
  v_interval := greatest(1, coalesce(p_interval_days, 30));

  if p_currency = 'PYG' then
    v_base := floor(round(v_financed) / p_installments_count);
    v_remainder := round(v_financed) - (v_base * p_installments_count);
  else
    v_base := floor((v_financed * 100) / p_installments_count) / 100;
    v_remainder := round((v_financed - (v_base * p_installments_count))::numeric, 2);
  end if;

  for v_i in 1..p_installments_count
  loop
    v_due := coalesce(p_first_due_date, current_date) + ((v_i - 1) * v_interval);
    v_amount := case when v_i = p_installments_count then v_base + v_remainder else v_base end;

    insert into public.credit_installments (
      credit_account_id,
      installment_number,
      due_date,
      amount,
      status
    )
    values (
      v_account_id,
      v_i,
      v_due,
      v_amount,
      'pending'
    );
  end loop;

  return v_account_id;
end;
$$;

-- RPC: Marcar parcela como paga e creditar no Caixa
create or replace function public.pay_credit_installment(
  p_installment_id uuid,
  p_paid_date date default current_date,
  p_add_to_cash boolean default true
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_inst record;
  v_acc record;
  v_cash_id uuid;
begin
  select * into v_inst
  from public.credit_installments
  where id = p_installment_id
  for update;

  if v_inst.id is null then
    raise exception 'Parcela não encontrada.';
  end if;
  if v_inst.status = 'paid' then
    raise exception 'Esta parcela já está marcada como paga.';
  end if;

  select * into v_acc
  from public.credit_accounts
  where id = v_inst.credit_account_id;

  if coalesce(p_add_to_cash, true) then
    insert into public.cash_movements (
      movement_date,
      movement_type,
      delta_brl,
      delta_pyg,
      exchange_rate,
      description,
      created_by
    )
    values (
      coalesce(p_paid_date, current_date),
      'sale_in',
      case when v_acc.currency = 'BRL' then v_inst.amount else 0 end,
      case when v_acc.currency = 'PYG' then round(v_inst.amount)::bigint else 0 end,
      v_acc.exchange_rate,
      format('Parcela %s/%s — %s', v_inst.installment_number, v_acc.installments_count, v_acc.customer_name),
      auth.uid()
    )
    returning id into v_cash_id;
  end if;

  update public.credit_installments
  set status = 'paid',
      paid_at = coalesce(p_paid_date, current_date),
      cash_movement_id = v_cash_id
  where id = p_installment_id;
end;
$$;

-- RPC: Estornar pagamento de parcela
create or replace function public.unpay_credit_installment(
  p_installment_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cash_id uuid;
begin
  select cash_movement_id into v_cash_id
  from public.credit_installments
  where id = p_installment_id
  for update;

  update public.credit_installments
  set status = 'pending',
      paid_at = null,
      cash_movement_id = null
  where id = p_installment_id;

  if v_cash_id is not null then
    delete from public.cash_movements where id = v_cash_id;
  end if;
end;
$$;

-- RPC: Excluir parcelamento e limpar movimentações de parcelas pagas
create or replace function public.delete_credit_account(
  p_account_id uuid
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.cash_movements
  where id in (
    select cash_movement_id
    from public.credit_installments
    where credit_account_id = p_account_id
      and cash_movement_id is not null
  );

  delete from public.credit_accounts where id = p_account_id;
end;
$$;

-- RPC auxiliar: Estornar quantidade ao estoque de um produto
create or replace function public.restore_product_stock(
  p_product_id uuid,
  p_qty integer
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'Quantidade de estorno deve ser maior que zero.';
  end if;

  update public.products
  set stock_qty = stock_qty + p_qty,
      updated_at = now()
  where id = p_product_id;
end;
$$;

-- RPC: Recalcular estoque, custo médio e último custo a partir do histórico de compras
create or replace function public.recalculate_product_costs(
  p_product_id uuid,
  p_stock_delta integer default 0
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_current_stock integer;
  v_current_avg bigint;
  v_current_last bigint;
  v_next_stock integer;
  v_remaining integer;
  v_weighted_sum numeric := 0;
  v_weighted_qty integer := 0;
  v_last_cost bigint := null;
  v_avg_cost bigint;
  v_take integer;
  v_rec record;
begin
  select stock_qty, real_unit_cost_pyg, last_unit_cost_pyg
    into v_current_stock, v_current_avg, v_current_last
    from public.products
    where id = p_product_id
    for update;

  if v_current_stock is null then
    raise exception 'Produto não encontrado para recálculo.';
  end if;

  v_next_stock := v_current_stock + coalesce(p_stock_delta, 0);
  if v_next_stock < 0 then
    raise exception 'Saldo em estoque não pode ficar negativo ao editar o pedido.';
  end if;

  v_remaining := v_next_stock;

  for v_rec in
    select pi.quantity, pi.real_unit_cost_pyg
    from public.purchase_items pi
    join public.purchase_orders po on po.id = pi.purchase_order_id
    where pi.product_id = p_product_id
    order by po.purchase_date desc, po.created_at desc, pi.created_at desc
  loop
    if v_last_cost is null then
      v_last_cost := v_rec.real_unit_cost_pyg;
    end if;

    if v_remaining > 0 then
      v_take := least(v_rec.quantity, v_remaining);
      v_weighted_sum := v_weighted_sum + (v_take::numeric * v_rec.real_unit_cost_pyg);
      v_weighted_qty := v_weighted_qty + v_take;
      v_remaining := v_remaining - v_take;
    end if;
  end loop;

  if v_last_cost is null then
    v_last_cost := v_current_last;
  end if;

  if v_weighted_qty > 0 then
    v_avg_cost := round(v_weighted_sum / v_weighted_qty)::bigint;
  else
    v_avg_cost := coalesce(v_last_cost, v_current_avg, 0);
  end if;

  update public.products
  set stock_qty = v_next_stock,
      real_unit_cost_pyg = coalesce(v_avg_cost, 0),
      last_unit_cost_pyg = coalesce(v_last_cost, 0),
      updated_at = now()
  where id = p_product_id;
end;
$$;

create table if not exists public.saved_quotes (
  id uuid primary key default gen_random_uuid(),
  customer_name text,
  quote_date date not null default current_date,
  exchange_rate numeric(12,4),
  total_cost_pyg bigint not null default 0,
  total_price_pyg bigint not null default 0,
  items jsonb not null default '[]'::jsonb,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_saved_quotes_created_at
  on public.saved_quotes(created_at desc);

alter table public.saved_quotes enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'saved_quotes'
      and policyname = 'authenticated_all_saved_quotes'
  ) then
    create policy "authenticated_all_saved_quotes" on public.saved_quotes
      for all to authenticated using (true) with check (true);
  end if;
end $$;

-- 10. Fotos de Produtos (até 3 fotos por produto no Supabase Storage)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'public_read_product_images'
  ) then
    create policy "public_read_product_images" on storage.objects
      for select to public using (bucket_id = 'product-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'authenticated_insert_product_images'
  ) then
    create policy "authenticated_insert_product_images" on storage.objects
      for insert to authenticated with check (bucket_id = 'product-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'authenticated_update_product_images'
  ) then
    create policy "authenticated_update_product_images" on storage.objects
      for update to authenticated
      using (bucket_id = 'product-images')
      with check (bucket_id = 'product-images');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'authenticated_delete_product_images'
  ) then
    create policy "authenticated_delete_product_images" on storage.objects
      for delete to authenticated using (bucket_id = 'product-images');
  end if;
end $$;

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  sort_order smallint not null default 0 check (sort_order >= 0 and sort_order < 3),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_product_images_product_id
  on public.product_images(product_id, sort_order, created_at);

alter table public.product_images enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'product_images'
      and policyname = 'authenticated_all_product_images'
  ) then
    create policy "authenticated_all_product_images" on public.product_images
      for all to authenticated using (true) with check (true);
  end if;
end $$;

-- 11. Log de usuário nas movimentações de caixa
alter table public.cash_movements
  add column if not exists created_by_email text;

update public.cash_movements cm
set created_by_email = u.email
from auth.users u
where cm.created_by = u.id
  and cm.created_by_email is null;

create or replace function public.populate_cash_movement_creator()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  new.created_by := coalesce(new.created_by, auth.uid());
  if new.created_by_email is null and new.created_by is not null then
    select email into new.created_by_email
    from auth.users
    where id = new.created_by;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'trg_cash_movements_creator'
  ) then
    create trigger trg_cash_movements_creator
      before insert on public.cash_movements
      for each row
      execute function public.populate_cash_movement_creator();
  end if;
end $$;

-- 12. Porcentagem de lucro padrão por produto (opcional; fallback para app_settings)
alter table public.products
  add column if not exists default_profit_percent numeric(6,2)
  check (default_profit_percent is null or (default_profit_percent >= 0 and default_profit_percent < 1000));
