-- Compras - migration incremental para o schema real da Gestão Adega Santa Inês.
-- Executar no Supabase SQL Editor como owner do projeto. Não altera tabelas existentes.

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  document text,
  phone text,
  email text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create unique index if not exists suppliers_document_unique
  on public.suppliers (document) where document is not null and btrim(document) <> '';

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id),
  supplier_name text,
  invoice_number text,
  invoice_key text,
  purchased_at date not null default current_date,
  received_at timestamptz,
  status text not null default 'rascunho' check (status in ('rascunho','confirmada','cancelada')),
  total numeric(14,2) not null default 0 check (total >= 0),
  attachment_path text,
  created_by uuid references auth.users(id),
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint purchases_invoice_key_unique unique (invoice_key)
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(14,4) not null check (unit_cost >= 0),
  previous_unit_cost numeric(14,4) not null default 0,
  update_product_cost boolean not null default false,
  line_total numeric(14,2) generated always as (round(quantity * unit_cost, 2)) stored,
  created_at timestamptz not null default now()
);

create index if not exists purchases_created_at_idx on public.purchases(created_at desc);
create index if not exists purchase_items_purchase_id_idx on public.purchase_items(purchase_id);
create index if not exists purchase_items_product_id_idx on public.purchase_items(product_id);

alter table public.suppliers enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;

drop policy if exists suppliers_read on public.suppliers;
create policy suppliers_read on public.suppliers for select to authenticated
using (public.current_role_name() = any (array['admin','estoque','financeiro']));
drop policy if exists suppliers_write on public.suppliers;
create policy suppliers_write on public.suppliers for all to authenticated
using (public.current_role_name() = any (array['admin','estoque']))
with check (public.current_role_name() = any (array['admin','estoque']));

drop policy if exists purchases_read on public.purchases;
create policy purchases_read on public.purchases for select to authenticated
using (public.current_role_name() = any (array['admin','estoque','financeiro']));
drop policy if exists purchases_insert on public.purchases;
create policy purchases_insert on public.purchases for insert to authenticated
with check (public.current_role_name() = any (array['admin','estoque']) and status = 'rascunho' and created_by is null or (public.current_role_name() = any (array['admin','estoque']) and status = 'rascunho'));
drop policy if exists purchases_update_draft on public.purchases;
create policy purchases_update_draft on public.purchases for update to authenticated
using (public.current_role_name() = any (array['admin','estoque']) and status = 'rascunho')
with check (public.current_role_name() = any (array['admin','estoque']) and status = 'rascunho');
drop policy if exists purchases_delete_draft on public.purchases;
create policy purchases_delete_draft on public.purchases for delete to authenticated
using (public.current_role_name() = any (array['admin','estoque']) and status = 'rascunho');

drop policy if exists purchase_items_read on public.purchase_items;
create policy purchase_items_read on public.purchase_items for select to authenticated
using (exists (select 1 from public.purchases p where p.id = purchase_id and public.current_role_name() = any (array['admin','estoque','financeiro'])));
drop policy if exists purchase_items_write_draft on public.purchase_items;
create policy purchase_items_write_draft on public.purchase_items for all to authenticated
using (exists (select 1 from public.purchases p where p.id = purchase_id and p.status = 'rascunho' and public.current_role_name() = any (array['admin','estoque'])))
with check (exists (select 1 from public.purchases p where p.id = purchase_id and p.status = 'rascunho' and public.current_role_name() = any (array['admin','estoque'])));

-- A função faz a confirmação inteira em uma transação. Repetir a chamada não duplica estoque.
create or replace function public.confirm_purchase(p_purchase_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase public.purchases%rowtype;
  v_count integer;
  v_total numeric(14,2);
begin
  if auth.uid() is null or public.current_role_name() not in ('admin','estoque') then
    raise exception 'Acesso negado para confirmar compras.';
  end if;

  select * into v_purchase
  from public.purchases
  where id = p_purchase_id
  for update;

  if not found then raise exception 'Compra não encontrada.'; end if;
  if v_purchase.status = 'confirmada' then raise exception 'Esta compra já foi confirmada.'; end if;
  if v_purchase.status <> 'rascunho' then raise exception 'Somente compras em rascunho podem ser confirmadas.'; end if;

  select count(*), coalesce(sum(line_total),0)
    into v_count, v_total
  from public.purchase_items where purchase_id = p_purchase_id;
  if v_count = 0 then raise exception 'Adicione pelo menos um item à compra.'; end if;

  if exists (
    select 1 from public.purchase_items i
    left join public.products p on p.id = i.product_id
    where i.purchase_id = p_purchase_id and (p.id is null or p.active is not true)
  ) then raise exception 'A compra contém produto inexistente ou inativo.'; end if;

  insert into public.stock_movements (product_id, movement_type, quantity, reference_id, note, created_by)
  select i.product_id, 'entrada', i.quantity, p_purchase_id,
         'Entrada por compra' || coalesce(' - nota ' || nullif(v_purchase.invoice_number,''), ''), auth.uid()
  from public.purchase_items i where i.purchase_id = p_purchase_id;

  update public.products p
  set cost_price = i.unit_cost
  from public.purchase_items i
  where i.purchase_id = p_purchase_id
    and i.product_id = p.id
    and i.update_product_cost is true;

  update public.purchases
  set status = 'confirmada', total = v_total,
      confirmed_by = auth.uid(), confirmed_at = now(), received_at = now()
  where id = p_purchase_id;

  return p_purchase_id;
end;
$$;
revoke all on function public.confirm_purchase(uuid) from public;
grant execute on function public.confirm_purchase(uuid) to authenticated;

-- Bucket privado para anexos das notas fiscais.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('purchase-invoices', 'purchase-invoices', false, 15728640, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists purchase_invoice_read on storage.objects;
create policy purchase_invoice_read on storage.objects for select to authenticated
using (bucket_id = 'purchase-invoices' and public.current_role_name() = any (array['admin','estoque','financeiro']));
drop policy if exists purchase_invoice_insert on storage.objects;
create policy purchase_invoice_insert on storage.objects for insert to authenticated
with check (bucket_id = 'purchase-invoices' and public.current_role_name() = any (array['admin','estoque']));
drop policy if exists purchase_invoice_delete on storage.objects;
create policy purchase_invoice_delete on storage.objects for delete to authenticated
using (bucket_id = 'purchase-invoices' and public.current_role_name() = any (array['admin','estoque']));
