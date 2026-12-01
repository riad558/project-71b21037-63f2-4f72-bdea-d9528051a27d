create table public.pi_payments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  payer_id uuid not null references public.profiles(id) on delete cascade,
  payee_id uuid not null references public.profiles(id) on delete cascade,
  payment_id text not null unique,
  amount numeric not null,
  currency text not null default 'PI',
  status text not null default 'pending',
  txid text,
  error_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pi_payments_amount_range check (amount > 0 and amount < 100000),
  constraint pi_payments_status_check check (status in ('pending','approved','paid','cancelled','failed'))
);

grant select on public.pi_payments to authenticated;
grant all on public.pi_payments to service_role;

alter table public.pi_payments enable row level security;

create policy "pi_payments_visible_to_the_people_involved"
on public.pi_payments for select
to authenticated
using (
  payer_id = auth.uid()
  or payee_id = auth.uid()
  or public.has_role(auth.uid(), 'admin')
);

create or replace function public.pi_payment_begin(_task_id uuid, _payment_id text, _amount numeric)
returns public.pi_payments
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tasks;
  r public.pi_payments;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if _payment_id is null or length(trim(_payment_id)) < 8 or length(trim(_payment_id)) > 120 then
    raise exception 'bad_payment_id';
  end if;
  if _amount is null or _amount <= 0 or _amount >= 100000 then
    raise exception 'bad_amount';
  end if;

  select * into t from public.tasks where id = _task_id;
  if not found then
    raise exception 'task_not_found';
  end if;
  if t.poster_id <> auth.uid() then
    raise exception 'not_poster';
  end if;
  if t.provider_id is null then
    raise exception 'no_provider';
  end if;
  if t.status in ('cancelled', 'disputed') then
    raise exception 'task_not_payable';
  end if;
  if exists (
    select 1 from public.pi_payments p
    where p.task_id = _task_id and p.payer_id = auth.uid() and p.status = 'paid'
  ) then
    raise exception 'already_paid';
  end if;
  if exists (select 1 from public.pi_payments p where p.payment_id = trim(_payment_id)) then
    raise exception 'payment_exists';
  end if;

  insert into public.pi_payments (task_id, payer_id, payee_id, payment_id, amount)
  values (_task_id, auth.uid(), t.provider_id, trim(_payment_id), _amount)
  returning * into r;
  return r;
end;
$$;

create or replace function public.pi_payment_settle(_payment_id text, _status text, _txid text, _note text)
returns public.pi_payments
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.pi_payments;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if _status not in ('approved','paid','cancelled','failed') then
    raise exception 'bad_status';
  end if;

  select * into r from public.pi_payments where payment_id = _payment_id;
  if not found then
    raise exception 'payment_not_found';
  end if;
  if r.payer_id <> auth.uid() then
    raise exception 'not_payer';
  end if;
  if r.status = 'paid' then
    return r;
  end if;

  update public.pi_payments
     set status = _status,
         txid = coalesce(nullif(_txid, ''), txid),
         error_note = nullif(_note, ''),
         updated_at = now()
   where id = r.id
   returning * into r;
  return r;
end;
$$;

revoke execute on function public.pi_payment_begin(uuid, text, numeric) from public, anon;
revoke execute on function public.pi_payment_settle(text, text, text, text) from public, anon;
grant execute on function public.pi_payment_begin(uuid, text, numeric) to authenticated;
grant execute on function public.pi_payment_settle(text, text, text, text) to authenticated;