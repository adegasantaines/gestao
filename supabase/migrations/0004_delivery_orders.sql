-- Delivery: estrutura inicial de pedidos compartilhados com a Gestão.
-- Migration incremental: não altera nem remove tabelas/dados existentes.
-- Aplicar somente depois de conferir o backup e o schema do projeto.

begin;

create table if not exists public.delivery_orders (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'site',
  external_order_id text not null,
  customer_name text not null,
  customer_phone text not null,
  fulfillment_type text not null check (fulfillment_type in ('entrega', 'retirada')),
  status text not null default 'recebido'
    check (status in ('recebido', 'aceito', 'em_preparacao', 'saiu_entrega', 'pronto_retirada', 'concluido', 'rejeitado', 'cancelado')),
  payment_method text not null,
  payment_status text not null default 'pendente'
    check (payment_status in ('pendente', 'confirmado', 'falhou', 'estornado')),
  subtotal numeric(14,2) not null check (subtotal >= 0),
  delivery_fee numeric(14,2) not null default 0 check (delivery_fee >= 0),
  total numeric(14,2) not null check (total >= 0),
  address_snapshot jsonb,
  notes text,
  payload jsonb not null default '{}'::jsonb,
  accepted_by uuid references auth.users(id),
  accepted_at timestamptz,
  completed_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancelled_at timestamptz,
  cancellation_reason text,
  sale_id uuid unique references public.sales(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_orders_source_external_unique unique (source, external_order_id),
  constraint delivery_orders_total_matches_check check (total = subtotal + delivery_fee),
  constraint delivery_orders_delivery_address_check check (
    fulfillment_type <> 'entrega' or (address_snapshot is not null and jsonb_typeof(address_snapshot) = 'object')
  )
);

create table if not exists public.delivery_order_items (
  id uuid primary key default gen_random_uuid(),
  delivery_order_id uuid not null references public.delivery_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  external_product_id text not null,
  product_name_snapshot text not null,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  line_total numeric(14,2) generated always as (round(quantity * unit_price, 2)) stored,
  created_at timestamptz not null default now(),
  constraint delivery_order_items_order_external_product_unique unique (delivery_order_id, external_product_id)
);

create table if not exists public.delivery_order_events (
  id uuid primary key default gen_random_uuid(),
  delivery_order_id uuid not null references public.delivery_orders(id) on delete cascade,
  event_type text not null,
  previous_status text,
  new_status text,
  description text,
  actor_id uuid references auth.users(id),
  actor_type text not null default 'system' check (actor_type in ('system', 'user')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists delivery_orders_created_at_idx
  on public.delivery_orders (created_at desc);
create index if not exists delivery_orders_status_created_at_idx
  on public.delivery_orders (status, created_at desc);
create index if not exists delivery_orders_customer_phone_idx
  on public.delivery_orders (customer_phone);
create index if not exists delivery_order_items_order_idx
  on public.delivery_order_items (delivery_order_id);
create index if not exists delivery_order_items_product_idx
  on public.delivery_order_items (product_id);
create index if not exists delivery_order_events_order_created_idx
  on public.delivery_order_events (delivery_order_id, created_at desc);

alter table public.delivery_orders enable row level security;
alter table public.delivery_order_items enable row level security;
alter table public.delivery_order_events enable row level security;

-- Escrita pública/autenticada não é permitida diretamente. A entrada do site
-- será feita por Edge Function usando segredo somente no servidor.
-- Usuários autenticados autorizados podem consultar pedidos na Gestão.
drop policy if exists delivery_orders_read on public.delivery_orders;
create policy delivery_orders_read
  on public.delivery_orders for select to authenticated
  using (public.current_role_name() = any (array['admin', 'caixa', 'estoque', 'financeiro']));

drop policy if exists delivery_order_items_read on public.delivery_order_items;
create policy delivery_order_items_read
  on public.delivery_order_items for select to authenticated
  using (exists (
    select 1 from public.delivery_orders o
    where o.id = delivery_order_id
      and public.current_role_name() = any (array['admin', 'caixa', 'estoque', 'financeiro'])
  ));

drop policy if exists delivery_order_events_read on public.delivery_order_events;
create policy delivery_order_events_read
  on public.delivery_order_events for select to authenticated
  using (exists (
    select 1 from public.delivery_orders o
    where o.id = delivery_order_id
      and public.current_role_name() = any (array['admin', 'caixa', 'estoque', 'financeiro'])
  ));

-- Não conceder INSERT/UPDATE/DELETE a anon/authenticated.
-- As Edge Functions/RPCs de serviço serão adicionadas em etapa posterior,
-- depois de validar transições, estoque e conversão em venda.

commit;
