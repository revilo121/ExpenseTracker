-- Run this in Supabase: SQL Editor -> New query -> paste -> Run.
-- It is safe to run again after updates: it only adds what is missing.
-- Every row belongs to the signed-in user; Row Level Security makes sure
-- each person can only ever see and change their own data.

create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  category     text not null,
  note         text not null default '' check (char_length(note) <= 80),
  spent_on     date not null default current_date,
  created_at   timestamptz not null default now()
);

create index if not exists expenses_user_date on public.expenses (user_id, spent_on);

create table if not exists public.settings (
  user_id      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  budget_cents integer not null default 0 check (budget_cents >= 0)
);

alter table public.expenses enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own expenses" on public.expenses;
create policy "own expenses" on public.expenses
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Let signed-in users reach the tables through the API. Newer Supabase
-- projects don't grant this automatically; the policies above still limit
-- each person to their own rows.
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update, delete on public.settings to authenticated;

-- Monthly bills (Meralco, water, internet...) with the day of the month they're due.
create table if not exists public.bills (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  due_day      integer not null check (due_day between 1 and 31),
  amount_cents integer check (amount_cents is null or amount_cents > 0),
  created_at   timestamptz not null default now()
);

alter table public.bills enable row level security;

drop policy if exists "own bills" on public.bills;
create policy "own bills" on public.bills
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.bills to authenticated;

-- A payment of a bill is an ordinary expense that remembers which bill it paid.
alter table public.expenses
  add column if not exists bill_id uuid references public.bills (id) on delete set null;
