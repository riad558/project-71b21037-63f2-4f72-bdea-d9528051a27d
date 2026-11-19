
create type public.app_role as enum ('admin','moderator','user');
create type public.account_status as enum ('active','restricted','suspended');
create type public.task_status as enum ('open','in_progress','submitted','completed','disputed','cancelled');
create type public.application_status as enum ('pending','accepted','rejected','withdrawn');
create type public.submission_decision as enum ('pending','accepted','revision_requested','disputed');
create type public.report_status as enum ('open','reviewing','resolved','dismissed');
create type public.dispute_status as enum ('open','under_review','resolved','closed');

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  headline text not null default '',
  bio text not null default '',
  skills text[] not null default '{}',
  services text not null default '',
  experience text not null default '',
  country text not null default '',
  avatar_url text,
  status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.profiles to anon, authenticated;
grant update (display_name, headline, bio, skills, services, experience, country, avatar_url) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

-- ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "Users read own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id);
create policy "Admins read all roles" on public.user_roles for select to authenticated using (public.has_role(auth.uid(), 'admin'));

create or replace function public.is_active_user(_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = _uid and status = 'active')
$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''), nullif(new.raw_user_meta_data->>'full_name',''), nullif(new.raw_user_meta_data->>'name',''), split_part(coalesce(new.email,''),'@',1)),
    new.raw_user_meta_data->>'avatar_url'
  );
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- TASKS
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 5 and 140),
  description text not null check (char_length(description) between 20 and 5000),
  category text not null,
  budget numeric(12,2) not null check (budget > 0),
  currency text not null default 'USD',
  deadline date,
  requirements text not null default '',
  status public.task_status not null default 'open',
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_status_idx on public.tasks (status, created_at desc);
create index tasks_poster_idx on public.tasks (poster_id);
create index tasks_provider_idx on public.tasks (provider_id);
grant select on public.tasks to anon, authenticated;
grant insert, delete on public.tasks to authenticated;
grant update (title, description, category, budget, currency, deadline, requirements, status) on public.tasks to authenticated;
grant all on public.tasks to service_role;
alter table public.tasks enable row level security;
create policy "Tasks visible unless hidden" on public.tasks for select to anon, authenticated
  using (not hidden or poster_id = auth.uid() or provider_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Active users post tasks" on public.tasks for insert to authenticated
  with check (poster_id = auth.uid() and status = 'open' and provider_id is null and hidden = false and public.is_active_user(auth.uid()));
create policy "Posters edit open tasks" on public.tasks for update to authenticated
  using (poster_id = auth.uid() and status = 'open')
  with check (poster_id = auth.uid() and status in ('open','cancelled') and provider_id is null);
create policy "Posters delete open tasks" on public.tasks for delete to authenticated
  using (poster_id = auth.uid() and status in ('open','cancelled'));
create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();

create or replace function public.is_task_participant(_task_id uuid, _uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tasks where id = _task_id and (poster_id = _uid or provider_id = _uid))
$$;

-- NOTIFICATIONS
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  task_id uuid references public.tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Own notifications read" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Own notifications update" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Own notifications delete" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- APPLICATIONS
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  provider_id uuid not null references public.profiles(id) on delete cascade,
  cover_letter text not null check (char_length(cover_letter) between 10 and 3000),
  proposed_budget numeric(12,2) check (proposed_budget > 0),
  status public.application_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (task_id, provider_id)
);
create index applications_task_idx on public.applications (task_id);
grant select, insert on public.applications to authenticated;
grant update (status) on public.applications to authenticated;
grant all on public.applications to service_role;
alter table public.applications enable row level security;
create policy "Applicant, poster or admin read" on public.applications for select to authenticated
  using (provider_id = auth.uid()
    or exists (select 1 from public.tasks t where t.id = task_id and t.poster_id = auth.uid())
    or public.has_role(auth.uid(), 'admin'));
create policy "Active users apply to open tasks" on public.applications for insert to authenticated
  with check (provider_id = auth.uid() and status = 'pending' and public.is_active_user(auth.uid())
    and exists (select 1 from public.tasks t where t.id = task_id and t.status = 'open' and t.poster_id <> auth.uid() and not t.hidden));
create policy "Applicants withdraw" on public.applications for update to authenticated
  using (provider_id = auth.uid() and status = 'pending')
  with check (provider_id = auth.uid() and status = 'withdrawn');

create or replace function public.notify_new_application() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, task_id, actor_id)
  select t.poster_id, 'new_application', t.id, new.provider_id from public.tasks t where t.id = new.task_id;
  return new;
end $$;
create trigger applications_notify after insert on public.applications for each row execute function public.notify_new_application();

create or replace function public.task_application_count(_task_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from public.applications where task_id = _task_id and status <> 'withdrawn'
$$;

-- MESSAGES
create table public.task_messages (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index task_messages_task_idx on public.task_messages (task_id, created_at);
grant select, insert on public.task_messages to authenticated;
grant all on public.task_messages to service_role;
alter table public.task_messages enable row level security;
create policy "Participants or admin read messages" on public.task_messages for select to authenticated
  using (public.is_task_participant(task_id, auth.uid()) or public.has_role(auth.uid(), 'admin'));
create policy "Participants send messages" on public.task_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_task_participant(task_id, auth.uid()) and public.is_active_user(auth.uid()));

-- SUBMISSIONS
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  provider_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  link text,
  decision public.submission_decision not null default 'pending',
  feedback text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index submissions_task_idx on public.submissions (task_id, created_at desc);
grant select on public.submissions to authenticated;
grant all on public.submissions to service_role;
alter table public.submissions enable row level security;
create policy "Participants or admin read submissions" on public.submissions for select to authenticated
  using (public.is_task_participant(task_id, auth.uid()) or public.has_role(auth.uid(), 'admin'));

-- REVIEWS
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  created_at timestamptz not null default now(),
  unique (task_id, reviewer_id)
);
create index reviews_reviewee_idx on public.reviews (reviewee_id, created_at desc);
grant select on public.reviews to anon, authenticated;
grant insert on public.reviews to authenticated;
grant all on public.reviews to service_role;
alter table public.reviews enable row level security;
create policy "Reviews are public" on public.reviews for select to anon, authenticated using (true);
create policy "Participants review completed tasks" on public.reviews for insert to authenticated
  with check (reviewer_id = auth.uid() and exists (
    select 1 from public.tasks t where t.id = task_id and t.status = 'completed'
      and ((t.poster_id = auth.uid() and t.provider_id = reviewee_id) or (t.provider_id = auth.uid() and t.poster_id = reviewee_id))));

-- REPORTS
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('user','task')),
  target_user_id uuid references public.profiles(id) on delete cascade,
  target_task_id uuid references public.tasks(id) on delete cascade,
  reason text not null check (reason in ('suspicious_account','inappropriate_task','fraudulent_offer','harassment','spam','other')),
  details text not null default '' check (char_length(details) <= 3000),
  status public.report_status not null default 'open',
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert on public.reports to authenticated;
grant update (status, admin_note) on public.reports to authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
create policy "Users file reports" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and admin_note = '');
create policy "Reporter or admin read reports" on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "Admins update reports" on public.reports for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create trigger reports_updated_at before update on public.reports for each row execute function public.set_updated_at();

-- DISPUTES
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  opened_by uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  status public.dispute_status not null default 'open',
  decision text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index disputes_task_idx on public.disputes (task_id);
grant select on public.disputes to authenticated;
grant all on public.disputes to service_role;
alter table public.disputes enable row level security;
create policy "Participants or admin read disputes" on public.disputes for select to authenticated
  using (public.is_task_participant(task_id, auth.uid()) or public.has_role(auth.uid(), 'admin'));
create trigger disputes_updated_at before update on public.disputes for each row execute function public.set_updated_at();

create or replace function public.can_access_dispute(_dispute_id uuid, _uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.disputes d where d.id = _dispute_id and public.is_task_participant(d.task_id, _uid))
$$;

create table public.dispute_entries (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('statement','evidence','status_change','decision','note')),
  body text not null default '' check (char_length(body) <= 4000),
  evidence_url text,
  created_at timestamptz not null default now()
);
create index dispute_entries_idx on public.dispute_entries (dispute_id, created_at);
grant select, insert on public.dispute_entries to authenticated;
grant all on public.dispute_entries to service_role;
alter table public.dispute_entries enable row level security;
create policy "Participants or admin read dispute entries" on public.dispute_entries for select to authenticated
  using (public.can_access_dispute(dispute_id, auth.uid()) or public.has_role(auth.uid(), 'admin'));
create policy "Participants add statements and evidence" on public.dispute_entries for insert to authenticated
  with check (author_id = auth.uid() and (
    (kind in ('statement','evidence') and public.can_access_dispute(dispute_id, auth.uid()))
    or (kind = 'note' and public.has_role(auth.uid(), 'admin'))));

-- WORKFLOW FUNCTIONS
create or replace function public.select_provider(_application_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.applications; t public.tasks;
begin
  select * into a from public.applications where id = _application_id;
  if not found then raise exception 'Application not found'; end if;
  select * into t from public.tasks where id = a.task_id for update;
  if t.poster_id <> auth.uid() then raise exception 'Not allowed'; end if;
  if t.status <> 'open' then raise exception 'Task is not open'; end if;
  if a.status <> 'pending' then raise exception 'Application is not pending'; end if;
  update public.tasks set provider_id = a.provider_id, status = 'in_progress' where id = t.id;
  update public.applications set status = case when id = a.id then 'accepted'::public.application_status else 'rejected'::public.application_status end
    where task_id = t.id and status = 'pending';
  insert into public.notifications (user_id, kind, task_id, actor_id) values (a.provider_id, 'selected', t.id, auth.uid());
end $$;

create or replace function public.submit_work(_task_id uuid, _message text, _link text default null) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = _task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if t.provider_id is distinct from auth.uid() then raise exception 'Not allowed'; end if;
  if t.status <> 'in_progress' then raise exception 'Task is not in progress'; end if;
  if not public.is_active_user(auth.uid()) then raise exception 'Account is not active'; end if;
  if coalesce(char_length(trim(_message)), 0) < 5 then raise exception 'Please describe your delivery'; end if;
  insert into public.submissions (task_id, provider_id, message, link) values (t.id, auth.uid(), trim(_message), nullif(trim(coalesce(_link,'')), ''));
  update public.tasks set status = 'submitted' where id = t.id;
  insert into public.notifications (user_id, kind, task_id, actor_id) values (t.poster_id, 'work_submitted', t.id, auth.uid());
end $$;

create or replace function public.accept_work(_task_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = _task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if t.poster_id <> auth.uid() then raise exception 'Not allowed'; end if;
  if t.status <> 'submitted' then raise exception 'Nothing to accept'; end if;
  update public.submissions set decision = 'accepted', decided_at = now() where task_id = t.id and decision = 'pending';
  update public.tasks set status = 'completed' where id = t.id;
  insert into public.notifications (user_id, kind, task_id, actor_id) values (t.provider_id, 'work_accepted', t.id, auth.uid());
end $$;

create or replace function public.request_revision(_task_id uuid, _feedback text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = _task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if t.poster_id <> auth.uid() then raise exception 'Not allowed'; end if;
  if t.status <> 'submitted' then raise exception 'Nothing to revise'; end if;
  if coalesce(char_length(trim(_feedback)), 0) < 5 then raise exception 'Please explain what to change'; end if;
  update public.submissions set decision = 'revision_requested', feedback = trim(_feedback), decided_at = now() where task_id = t.id and decision = 'pending';
  update public.tasks set status = 'in_progress' where id = t.id;
  insert into public.notifications (user_id, kind, task_id, actor_id) values (t.provider_id, 'revision_requested', t.id, auth.uid());
end $$;

create or replace function public.report_problem(_task_id uuid, _reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t public.tasks; d_id uuid; other uuid;
begin
  select * into t from public.tasks where id = _task_id for update;
  if not found then raise exception 'Task not found'; end if;
  if not (t.poster_id = auth.uid() or t.provider_id = auth.uid()) then raise exception 'Not allowed'; end if;
  if t.status not in ('in_progress','submitted') then raise exception 'This task cannot be disputed now'; end if;
  if coalesce(char_length(trim(_reason)), 0) < 10 then raise exception 'Please describe the problem'; end if;
  update public.submissions set decision = 'disputed', decided_at = now() where task_id = t.id and decision = 'pending';
  update public.tasks set status = 'disputed' where id = t.id;
  insert into public.disputes (task_id, opened_by, reason) values (t.id, auth.uid(), trim(_reason)) returning id into d_id;
  insert into public.dispute_entries (dispute_id, author_id, kind, body) values (d_id, auth.uid(), 'statement', trim(_reason));
  other := case when t.poster_id = auth.uid() then t.provider_id else t.poster_id end;
  if other is not null then
    insert into public.notifications (user_id, kind, task_id, actor_id) values (other, 'dispute_opened', t.id, auth.uid());
  end if;
  return d_id;
end $$;

-- ADMIN FUNCTIONS
create or replace function public.admin_update_dispute(_dispute_id uuid, _status public.dispute_status, _decision text default null, _task_status public.task_status default null) returns void
language plpgsql security definer set search_path = public as $$
declare d public.disputes; t public.tasks;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  select * into d from public.disputes where id = _dispute_id for update;
  if not found then raise exception 'Dispute not found'; end if;
  update public.disputes set status = _status, decision = coalesce(nullif(trim(coalesce(_decision,'')), ''), decision) where id = d.id;
  if d.status is distinct from _status then
    insert into public.dispute_entries (dispute_id, author_id, kind, body) values (d.id, auth.uid(), 'status_change', _status::text);
  end if;
  if nullif(trim(coalesce(_decision,'')), '') is not null then
    insert into public.dispute_entries (dispute_id, author_id, kind, body) values (d.id, auth.uid(), 'decision', trim(_decision));
  end if;
  if _task_status is not null then
    update public.tasks set status = _task_status where id = d.task_id;
    insert into public.dispute_entries (dispute_id, author_id, kind, body) values (d.id, auth.uid(), 'status_change', 'task:' || _task_status::text);
  end if;
  select * into t from public.tasks where id = d.task_id;
  insert into public.notifications (user_id, kind, task_id, actor_id)
    select u, 'dispute_updated', t.id, auth.uid() from unnest(array[t.poster_id, t.provider_id]) as u where u is not null;
end $$;

create or replace function public.admin_set_user_status(_user_id uuid, _status public.account_status) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  if _user_id = auth.uid() then raise exception 'You cannot change your own status'; end if;
  update public.profiles set status = _status where id = _user_id;
end $$;

create or replace function public.admin_set_task_hidden(_task_id uuid, _hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Admins only'; end if;
  update public.tasks set hidden = _hidden where id = _task_id;
end $$;

revoke execute on function public.select_provider(uuid) from public, anon;
revoke execute on function public.submit_work(uuid, text, text) from public, anon;
revoke execute on function public.accept_work(uuid) from public, anon;
revoke execute on function public.request_revision(uuid, text) from public, anon;
revoke execute on function public.report_problem(uuid, text) from public, anon;
revoke execute on function public.admin_update_dispute(uuid, public.dispute_status, text, public.task_status) from public, anon;
revoke execute on function public.admin_set_user_status(uuid, public.account_status) from public, anon;
revoke execute on function public.admin_set_task_hidden(uuid, boolean) from public, anon;
grant execute on function public.select_provider(uuid) to authenticated;
grant execute on function public.submit_work(uuid, text, text) to authenticated;
grant execute on function public.accept_work(uuid) to authenticated;
grant execute on function public.request_revision(uuid, text) to authenticated;
grant execute on function public.report_problem(uuid, text) to authenticated;
grant execute on function public.admin_update_dispute(uuid, public.dispute_status, text, public.task_status) to authenticated;
grant execute on function public.admin_set_user_status(uuid, public.account_status) to authenticated;
grant execute on function public.admin_set_task_hidden(uuid, boolean) to authenticated;
grant execute on function public.task_application_count(uuid) to anon, authenticated;

alter publication supabase_realtime add table public.task_messages;
alter publication supabase_realtime add table public.notifications;
