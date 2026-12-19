-- Maison Royale: reusable multi-restaurant foundation
-- Apply in a fresh Supabase project using the SQL Editor or Supabase migrations.
-- Public users can read published restaurant/menu information only.
-- Order and reservation creation is intended to go through trusted server-side functions.

create extension if not exists pgcrypto;

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  tagline text,
  logo_url text,
  primary_color text not null default '#b8945b',
  currency_code text not null default 'NGN',
  timezone text not null default 'Africa/Lagos',
  phone text,
  email text,
  whatsapp_number text,
  facebook_url text,
  address text,
  delivery_enabled boolean not null default true,
  reservations_enabled boolean not null default true,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurant_members (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);

create table public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  description text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, name),
  unique (id, restaurant_id)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid,
  name text not null,
  description text,
  image_url text,
  price_minor integer not null check (price_minor >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, restaurant_id)
    references public.menu_categories(id, restaurant_id) on delete set null (category_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  order_number bigint generated always as identity,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  delivery_address text not null,
  delivery_area text,
  landmark text,
  requested_delivery_at timestamptz,
  payment_method text,
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'pending', 'paid', 'refunded')),
  status text not null default 'new'
    check (status in ('new', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled')),
  subtotal_minor integer not null default 0 check (subtotal_minor >= 0),
  delivery_fee_minor integer not null default 0 check (delivery_fee_minor >= 0),
  total_minor integer not null default 0 check (total_minor >= 0),
  special_instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, order_number)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  item_name_snapshot text not null,
  unit_price_minor integer not null check (unit_price_minor >= 0),
  quantity integer not null check (quantity between 1 and 50),
  line_total_minor integer not null check (line_total_minor >= 0)
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  reservation_number bigint generated always as identity,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  reservation_at timestamptz not null,
  guest_count integer not null check (guest_count between 1 and 50),
  occasion text,
  special_requests text,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'declined', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, reservation_number)
);

create index orders_restaurant_status_created_idx
  on public.orders (restaurant_id, status, created_at desc);
create index reservations_restaurant_date_status_idx
  on public.reservations (restaurant_id, reservation_at, status);
create index menu_items_restaurant_category_idx
  on public.menu_items (restaurant_id, category_id, sort_order);

create or replace function public.is_restaurant_member(target_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select exists (
    select 1
    from public.restaurant_members rm
    where rm.restaurant_id = target_restaurant_id
      and rm.user_id = (select auth.uid())
  );
$;

create or replace function public.is_restaurant_admin(target_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select exists (
    select 1
    from public.restaurant_members rm
    where rm.restaurant_id = target_restaurant_id
      and rm.user_id = (select auth.uid())
      and rm.role in ('owner', 'admin')
  );
$;

alter table public.restaurants enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reservations enable row level security;

create policy "Published restaurant profiles are public"
  on public.restaurants for select
  to anon, authenticated
  using (is_published = true);

create policy "Restaurant members can view their restaurant"
  on public.restaurants for select
  to authenticated
  using (public.is_restaurant_member(id));

create policy "Owners and admins can update restaurant profile"
  on public.restaurants for update
  to authenticated
  using (
    exists (
      select 1 from public.restaurant_members rm
      where rm.restaurant_id = id
        and rm.user_id = (select auth.uid())
        and rm.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.restaurant_members rm
      where rm.restaurant_id = id
        and rm.user_id = (select auth.uid())
        and rm.role in ('owner', 'admin')
    )
  );

create policy "Members can view their membership"
  on public.restaurant_members for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_restaurant_member(restaurant_id));

create policy "Members can view menu categories"
  on public.menu_categories for select
  to authenticated
  using (public.is_restaurant_member(restaurant_id));

create policy "Public can view active categories for published restaurants"
  on public.menu_categories for select
  to anon, authenticated
  using (
    is_active = true and exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.is_published = true
    )
  );

create policy "Members can manage menu categories"
  on public.menu_categories for all
  to authenticated
  using (public.is_restaurant_admin(restaurant_id))
  with check (public.is_restaurant_admin(restaurant_id));

create policy "Members can view menu items"
  on public.menu_items for select
  to authenticated
  using (public.is_restaurant_member(restaurant_id));

create policy "Public can view available items for published restaurants"
  on public.menu_items for select
  to anon, authenticated
  using (
    is_available = true and exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.is_published = true
    )
  );

create policy "Members can manage menu items"
  on public.menu_items for all
  to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

create policy "Members can view orders"
  on public.orders for select
  to authenticated
  using (public.is_restaurant_member(restaurant_id));

create policy "Members can update orders"
  on public.orders for update
  to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

create policy "Members can view order items"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and public.is_restaurant_member(o.restaurant_id)
    )
  );

create policy "Members can view reservations"
  on public.reservations for select
  to authenticated
  using (public.is_restaurant_member(restaurant_id));

create policy "Members can update reservations"
  on public.reservations for update
  to authenticated
  using (public.is_restaurant_member(restaurant_id))
  with check (public.is_restaurant_member(restaurant_id));

-- Intentionally no anonymous INSERT/SELECT policies on orders, order_items,
-- or reservations. Trusted server-side endpoints will validate and create them.
