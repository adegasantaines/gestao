-- Adega Santa Inês Gestão — estrutura inicial.
-- Execute em um projeto Supabase novo/revisado. Revise políticas antes de produção.
create extension if not exists pgcrypto;

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('admin','operador')),
  description text
);

insert into public.roles(name, description) values
 ('admin','Acesso administrativo'), ('operador','Acesso operacional')
on conflict (name) do nothing;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role_id uuid references public.roles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  sku text unique,
  sale_price numeric(12,2) not null check (sale_price >= 0),
  cost_price numeric(12,2) check (cost_price is null or cost_price >= 0),
  stock_quantity numeric(12,3) not null default 0 check (stock_quantity >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  movement_type text not null check (movement_type in ('entrada','saida','ajuste','estorno')),
  quantity numeric(12,3) not null check (quantity > 0),
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  document text,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id) on delete set null,
  total numeric(12,2) not null check (total >= 0),
  purchased_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0)
);

create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  opened_by uuid not null references public.profiles(id),
  closed_by uuid references public.profiles(id),
  opening_amount numeric(12,2) not null check (opening_amount >= 0),
  closing_amount numeric(12,2) check (closing_amount is null or closing_amount >= 0),
  status text not null default 'aberto' check (status in ('aberto','fechado')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  check ((status = 'aberto' and closed_at is null) or (status = 'fechado' and closed_at is not null))
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  cash_session_id uuid references public.cash_sessions(id),
  user_id uuid references public.profiles(id),
  total numeric(12,2) not null check (total >= 0),
  status text not null default 'concluida' check (status in ('aberta','concluida','cancelada','estornada')),
  payment_method text,
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  subtotal numeric(12,2) not null check (subtotal >= 0)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  description text not null,
  amount numeric(12,2) not null check (amount > 0),
  category text,
  expense_date timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.delivery_orders (
  id uuid primary key default gen_random_uuid(),
  external_order_id text not null,
  source text not null default 'delivery_v3_6',
  status text not null default 'recebido',
  total numeric(12,2) not null check (total >= 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint delivery_orders_idempotency unique (source, external_order_id)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_stock_movements_product_date on public.stock_movements(product_id, created_at desc);
create index if not exists idx_purchases_supplier_date on public.purchases(supplier_id, purchased_at desc);
create index if not exists idx_sales_created_at on public.sales(created_at desc);
create index if not exists idx_sales_status on public.sales(status);
create index if not exists idx_delivery_orders_created_at on public.delivery_orders(created_at desc);
create index if not exists idx_audit_logs_entity_date on public.audit_logs(entity, created_at desc);

-- RLS ativada em todas as tabelas de negócio.
do $$
declare t text;
begin
  foreach t in array array['roles','profiles','categories','products','stock_movements','suppliers','purchases','purchase_items','cash_sessions','sales','sale_items','expenses','delivery_orders','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Usuários autenticados podem consultar dados operacionais; escrita autenticada
-- é uma política inicial ampla e deve ser refinada por função/ação antes da produção.
create policy "authenticated read roles" on public.roles for select to authenticated using (true);
create policy "users read own profile" on public.profiles for select to authenticated using (id = auth.uid());
create policy "users update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "authenticated access categories" on public.categories for all to authenticated using (true) with check (true);
create policy "authenticated access products" on public.products for all to authenticated using (true) with check (true);
create policy "authenticated access stock_movements" on public.stock_movements for all to authenticated using (true) with check (true);
create policy "authenticated access suppliers" on public.suppliers for all to authenticated using (true) with check (true);
create policy "authenticated access purchases" on public.purchases for all to authenticated using (true) with check (true);
create policy "authenticated access purchase_items" on public.purchase_items for all to authenticated using (true) with check (true);
create policy "authenticated access cash_sessions" on public.cash_sessions for all to authenticated using (true) with check (true);
create policy "authenticated access sales" on public.sales for all to authenticated using (true) with check (true);
create policy "authenticated access sale_items" on public.sale_items for all to authenticated using (true) with check (true);
create policy "authenticated access expenses" on public.expenses for all to authenticated using (true) with check (true);
create policy "authenticated access delivery_orders" on public.delivery_orders for all to authenticated using (true) with check (true);
create policy "authenticated access audit_logs" on public.audit_logs for select to authenticated using (true);
create policy "authenticated insert audit_logs" on public.audit_logs for insert to authenticated with check (user_id = auth.uid());

-- Criação automática do perfil para novos usuários. O papel deve ser atribuído
-- por um administrador via SQL/fluxo seguro; não confiar em metadados do cliente.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();
