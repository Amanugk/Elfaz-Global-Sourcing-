-- SourceBridge MVP database schema
-- Run this in Supabase SQL Editor after creating a project.
-- IMPORTANT: never put a service_role key in frontend code.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text unique,
  full_name text,
  role text not null default 'customer'
    check (role in ('customer','owner','admin','order_manager','finance','procurement','shipping','support')),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  product_name text not null,
  category text not null,
  quantity integer not null default 1 check (quantity > 0),
  order_type text not null check (order_type in ('Individual','Collective')),
  product_url text,
  description text,
  photo_path text,
  quoted_total numeric(14,2),
  status text not null default 'Submitted',
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  receipt_path text not null,
  status text not null default 'Pending review'
    check (status in ('Pending review','Approved','Rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  target_type text,
  target_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid()
    and p.role in ('owner','admin','order_manager','finance','procurement','shipping','support'));
$$;

create or replace function public.has_role(allowed text[])
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = any(allowed));
$$;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.activity_logs enable row level security;

create policy "profiles read self or staff" on public.profiles for select
using (id = auth.uid() or public.is_staff());
create policy "owner manage profiles" on public.profiles for all
using (public.has_role(array['owner'])) with check (public.has_role(array['owner']));

create policy "customer reads own orders or staff reads all" on public.orders for select
using (customer_id = auth.uid() or public.is_staff());
create policy "customer creates own orders" on public.orders for insert
with check (customer_id = auth.uid());
create policy "staff updates orders" on public.orders for update
using (public.has_role(array['owner','admin','order_manager','procurement','shipping']))
with check (public.has_role(array['owner','admin','order_manager','procurement','shipping']));
create policy "owner deletes orders" on public.orders for delete
using (public.has_role(array['owner']));

create policy "customer reads own payments or finance staff" on public.payments for select
using (customer_id = auth.uid() or public.has_role(array['owner','admin','finance']));
create policy "customer uploads own payment" on public.payments for insert
with check (customer_id = auth.uid() and exists(select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "finance staff reviews payment" on public.payments for update
using (public.has_role(array['owner','admin','finance']))
with check (public.has_role(array['owner','admin','finance']));

create policy "owner reads logs" on public.activity_logs for select
using (public.has_role(array['owner','admin']));
create policy "authenticated writes logs" on public.activity_logs for insert
with check (actor_id = auth.uid());

-- Automatically create a customer profile after signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, phone, role)
  values (new.id, new.phone, 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Storage buckets: private customer uploads.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
 ('product-photos','product-photos',false,10485760,array['image/jpeg','image/png','image/webp']),
 ('payment-receipts','payment-receipts',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy "customers upload own product photos" on storage.objects for insert to authenticated
with check (bucket_id = 'product-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "customers view own product photos and staff view" on storage.objects for select to authenticated
using (bucket_id = 'product-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
create policy "customers upload own receipts" on storage.objects for insert to authenticated
with check (bucket_id = 'payment-receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "finance and owner view receipts" on storage.objects for select to authenticated
using (bucket_id = 'payment-receipts' and ((storage.foldername(name))[1] = auth.uid()::text or public.has_role(array['owner','admin','finance'])));

-- IMPORTANT: After you create your own account, promote that account to owner
-- by running the following with your actual phone number:
-- update public.profiles set role = 'owner' where phone = '+2519XXXXXXXX';
-- Do not give owner role to anyone else.
