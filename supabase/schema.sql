-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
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
