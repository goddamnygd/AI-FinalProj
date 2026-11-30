-- =====================================================================
-- School Lost and Found Management System: database setup
-- Paste the WHOLE file into the Supabase SQL Editor and click Run, once.
-- It runs as one transaction: if anything fails, nothing is saved.
-- =====================================================================
begin;

create schema if not exists private;

-- ---------- 1. TABLES -------------------------------------------------

create table public.roles (
  id          smallint primary key,
  name        text not null unique,
  created_at  timestamptz not null default now()
);
insert into public.roles (id, name) values (1,'member'), (2,'personnel'), (3,'admin');

create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null default '' check (char_length(full_name) <= 120),
  school_id_no  text unique check (char_length(school_id_no) <= 40),
  role_id       smallint not null default 1 references public.roles(id),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(trim(name)) between 2 and 60),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.items (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid not null references public.profiles(id),
  category_id   uuid not null references public.categories(id),
  report_type   text not null check (report_type in ('lost','found')),
  name          text not null check (char_length(trim(name)) between 2 and 100),
  description   text not null check (char_length(trim(description)) between 5 and 2000),
  location      text not null check (char_length(trim(location)) between 2 and 200),
  event_date    date not null,
  status        text not null default 'open'
                check (status in ('open','pending_claim','claimed','archived')),
  review_state  text not null default 'pending'
                check (review_state in ('pending','approved','rejected')),
  review_note   text,
  search        tsvector generated always as
                (to_tsvector('english', name || ' ' || description)) stored,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.item_private_details (
  item_id           uuid primary key references public.items(id) on delete cascade,
  hidden_marks      text,
  serial_no         text,
  storage_location  text,
  created_at        timestamptz not null default now()
);

create table public.item_images (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid not null references public.items(id) on delete cascade,
  storage_path  text not null unique,
  created_at    timestamptz not null default now()
);

create table public.claim_requests (
  id             uuid primary key default gen_random_uuid(),
  item_id        uuid not null references public.items(id),
  claimant_id    uuid not null references public.profiles(id),
  proof_text     text not null check (char_length(trim(proof_text)) between 10 and 2000),
  proof_path     text,
  status         text not null default 'pending'
                 check (status in ('pending','approved','rejected','cancelled','released')),
  decision_note  text,
  decided_by     uuid references public.profiles(id),
  decided_at     timestamptz,
  released_by    uuid references public.profiles(id),
  released_at    timestamptz,
  created_at     timestamptz not null default now()
);
create unique index claim_one_active_per_user on public.claim_requests (item_id, claimant_id)
  where status in ('pending','approved','released');
create unique index claim_one_winner_per_item on public.claim_requests (item_id)
  where status in ('approved','released');

create table public.found_responses (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid not null references public.items(id),
  responder_id  uuid not null references public.profiles(id),
  message       text not null check (char_length(trim(message)) between 5 and 1000),
  status        text not null default 'new' check (status in ('new','reviewed','closed')),
  created_at    timestamptz not null default now()
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  item_id     uuid references public.items(id) on delete cascade,
  type        text not null check (type in
              ('new_claim','claim_decision','found_response','possible_match','review_result')),
  message     text not null,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table public.item_status_history (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items(id),
  old_status  text,
  new_status  text not null,
  changed_by  uuid references public.profiles(id) on delete set null,
  changed_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create table public.activity_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.profiles(id) on delete set null,
  action       text not null,
  target_type  text not null,
  target_id    text,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create table public.system_settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ---------- 2. INDEXES ------------------------------------------------

create index items_search_idx   on public.items using gin (search);
create index items_filter_idx   on public.items (report_type, status, category_id, event_date desc);
create index items_reporter_idx on public.items (reporter_id);
create index images_item_idx    on public.item_images (item_id);
create index claims_item_idx    on public.claim_requests (item_id);
create index claims_user_idx    on public.claim_requests (claimant_id);
create index responses_item_idx on public.found_responses (item_id);
create index notif_user_idx     on public.notifications (user_id, created_at desc);
create index history_item_idx   on public.item_status_history (item_id, changed_at);
create index logs_created_idx   on public.activity_logs (created_at desc);

-- ---------- 3. HELPER FUNCTIONS (not reachable from the browser API) --

create function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select r.name from public.profiles p join public.roles r on r.id = p.role_id
  where p.id = auth.uid() and p.is_active
$$;

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_role() is not null
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('personnel','admin'), false)
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'admin', false)
$$;

create function private.can_view_item(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active() and exists (
    select 1 from public.items i where i.id = p_item and (
      private.is_staff()
      or i.reporter_id = auth.uid()
      or (i.review_state = 'approved' and i.status <> 'archived')
      or exists (select 1 from public.claim_requests c
                 where c.item_id = i.id and c.claimant_id = auth.uid())
    ))
$$;

-- Owner may edit while a post awaits review, or while their lost report is open.
create function private.can_edit_item(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active() and exists (
    select 1 from public.items i where i.id = p_item and (
      private.is_staff()
      or (i.reporter_id = auth.uid() and (
            i.review_state = 'pending'
            or (i.report_type = 'lost' and i.status = 'open' and i.review_state = 'approved')))
    ))
$$;

create function private.owns_item(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.items where id = p_item and reporter_id = auth.uid())
$$;

create function private.notify(p_user uuid, p_item uuid, p_type text, p_message text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, item_id, type, message)
  values (p_user, p_item, p_type, p_message)
$$;

create function private.refresh_item_status(p_item uuid) returns void
language sql security definer set search_path = '' as $$
  update public.items i set status =
    case when exists (select 1 from public.claim_requests c
                      where c.item_id = i.id and c.status in ('pending','approved'))
         then 'pending_claim' else 'open' end
  where i.id = p_item and i.status in ('open','pending_claim')
$$;

-- Possible match: same category, found date from 1 day before to 14 days
-- after the loss, and at least one shared keyword.
create function private.find_matches(p_item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  for m in
    select l.id lost_id, l.name lost_name, l.reporter_id lost_user,
           f.id found_id, f.name found_name, f.reporter_id found_user
    from public.items l
    join public.items f on f.report_type = 'found' and f.category_id = l.category_id
    where l.report_type = 'lost' and (l.id = p_item or f.id = p_item)
      and l.status = 'open' and f.status = 'open'
      and l.review_state = 'approved' and f.review_state = 'approved'
      and l.reporter_id <> f.reporter_id
      and f.event_date between l.event_date - 1 and l.event_date + 14
      and tsvector_to_array(l.search) && tsvector_to_array(f.search)
  loop
    perform private.notify(m.lost_user, m.found_id, 'possible_match',
      'A found item may match your lost "' || m.lost_name || '".');
    perform private.notify(m.found_user, m.lost_id, 'possible_match',
      'A lost report may match the "' || m.found_name || '" you found.');
  end loop;
end $$;

-- ---------- 4. TRIGGERS -----------------------------------------------

-- Create a profile for every new account. The role is never taken from the browser.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, school_id_no)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120),
          nullif(left(trim(new.raw_user_meta_data->>'school_id_no'), 40), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Profiles for accounts created before this script ran.
insert into public.profiles (id, full_name)
select id, left(coalesce(raw_user_meta_data->>'full_name', ''), 120) from auth.users;

create function private.items_before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.event_date > (now() at time zone 'Asia/Manila')::date then
    raise exception 'The date cannot be in the future';
  end if;
  if (tg_op = 'INSERT' or new.category_id <> old.category_id)
     and not exists (select 1 from public.categories where id = new.category_id and is_active) then
    raise exception 'This category is not available';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.reporter_id  := auth.uid();
    new.status       := 'open';
    new.review_note  := null;
    new.review_state := case when new.report_type = 'lost' or private.is_staff()
                             then 'approved' else 'pending' end;
    new.created_at   := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger items_before_write before insert or update on public.items
  for each row execute function private.items_before_write();

create function private.items_after_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.item_status_history (item_id, new_status, changed_by)
    values (new.id, new.status, auth.uid());
    if new.review_state = 'approved' then perform private.find_matches(new.id); end if;
  elsif new.status <> old.status then
    insert into public.item_status_history (item_id, old_status, new_status, changed_by)
    values (new.id, old.status, new.status, auth.uid());
  end if;
  return null;
end $$;
create trigger items_after_write after insert or update on public.items
  for each row execute function private.items_after_write();

create function private.limit_item_images() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_max int;
begin
  perform 1 from public.items where id = new.item_id for update;
  select (value #>> '{}')::int into v_max from public.system_settings
  where key = 'max_images_per_item';
  if (select count(*) from public.item_images where item_id = new.item_id) >= coalesce(v_max, 3) then
    raise exception 'This item already has the maximum number of photos';
  end if;
  return new;
end $$;
create trigger limit_item_images before insert on public.item_images
  for each row execute function private.limit_item_images();

create function private.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v jsonb := to_jsonb(new);
begin
  insert into public.activity_logs (actor_id, action, target_type, target_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(v->>'id', v->>'key'),
    jsonb_strip_nulls(jsonb_build_object(
      'status', v->'status', 'review_state', v->'review_state',
      'role_id', v->'role_id', 'is_active', v->'is_active',
      'name', v->'name', 'value', v->'value')));
  return null;
end $$;
create trigger log_items      after insert or update on public.items
  for each row execute function private.log_activity();
create trigger log_claims     after insert or update on public.claim_requests
  for each row execute function private.log_activity();
create trigger log_responses  after insert or update on public.found_responses
  for each row execute function private.log_activity();
create trigger log_profiles   after update on public.profiles
  for each row execute function private.log_activity();
create trigger log_categories after insert or update on public.categories
  for each row execute function private.log_activity();
create trigger log_settings   after update on public.system_settings
  for each row execute function private.log_activity();

-- ---------- 5. BUSINESS ACTIONS (called with supabase.rpc) ------------

create function public.review_item(p_item uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare i public.items;
begin
  if not private.is_staff() then raise exception 'Staff only'; end if;
  select * into i from public.items where id = p_item for update;
  if not found then raise exception 'Item not found'; end if;
  if p_approve is null then raise exception 'Choose approve or reject'; end if;
  if i.status <> 'open' then raise exception 'Only open items can be reviewed'; end if;
  update public.items
     set review_state = case when p_approve then 'approved' else 'rejected' end,
         review_note = p_note
   where id = p_item;
  perform private.notify(i.reporter_id, i.id, 'review_result',
    'Your post "' || i.name || '" was ' ||
    case when p_approve then 'approved.' else 'rejected. ' || coalesce(p_note, '') end);
  if p_approve and i.review_state <> 'approved' then perform private.find_matches(p_item); end if;
end $$;

create function public.submit_claim(p_item uuid, p_proof_text text, p_proof_path text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.items; v_id uuid;
begin
  if not private.is_active() then raise exception 'Not allowed'; end if;
  select * into i from public.items where id = p_item for update;
  if not found or i.report_type <> 'found' or i.review_state <> 'approved'
     or i.status not in ('open','pending_claim') then
    raise exception 'This item cannot be claimed';
  end if;
  if i.reporter_id = auth.uid() then raise exception 'You cannot claim an item you posted'; end if;
  if exists (select 1 from public.claim_requests where item_id = p_item and status = 'approved') then
    raise exception 'Another claim has already been approved';
  end if;
  if p_proof_path is not null and split_part(p_proof_path, '/', 1) <> auth.uid()::text then
    raise exception 'Invalid proof file';
  end if;
  insert into public.claim_requests (item_id, claimant_id, proof_text, proof_path)
  values (p_item, auth.uid(), p_proof_text, p_proof_path) returning id into v_id;
  perform private.refresh_item_status(p_item);
  perform private.notify(i.reporter_id, i.id, 'new_claim',
    'Someone submitted a claim for "' || i.name || '".');
  return v_id;
end $$;

create function public.cancel_claim(p_claim uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_item uuid;
begin
  if not private.is_active() then raise exception 'Not allowed'; end if;
  select item_id into v_item from public.claim_requests
  where id = p_claim and claimant_id = auth.uid();
  if not found then raise exception 'Claim not found'; end if;
  perform 1 from public.items where id = v_item for update;
  update public.claim_requests set status = 'cancelled'
  where id = p_claim and status in ('pending','approved');
  if not found then raise exception 'This claim can no longer be cancelled'; end if;
  perform private.refresh_item_status(v_item);
end $$;

-- Approve or reject. Rejecting an approved (not yet released) claim is allowed.
create function public.decide_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.claim_requests; i public.items; o record;
begin
  if not private.is_staff() then raise exception 'Staff only'; end if;
  select * into c from public.claim_requests where id = p_claim;
  if not found then raise exception 'Claim not found'; end if;
  select * into i from public.items where id = c.item_id for update;
  select * into c from public.claim_requests where id = p_claim for update;
  if c.claimant_id = auth.uid() or i.reporter_id = auth.uid() then
    raise exception 'You cannot decide a claim involving yourself';
  end if;
  if p_approve is null then raise exception 'Choose approve or reject'; end if;
  if i.status not in ('open','pending_claim') or c.status not in ('pending','approved')
     or (p_approve and c.status <> 'pending') then
    raise exception 'This claim cannot be changed';
  end if;
  if not p_approve and coalesce(trim(p_note), '') = '' then
    raise exception 'Give a reason for the rejection';
  end if;
  update public.claim_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decision_note = p_note, decided_by = auth.uid(), decided_at = now()
   where id = p_claim;
  perform private.notify(c.claimant_id, i.id, 'claim_decision',
    'Your claim for "' || i.name || '" was ' ||
    case when p_approve then 'approved. Bring your ID to the office.'
         else 'rejected: ' || p_note end);
  if p_approve then
    for o in
      update public.claim_requests
         set status = 'rejected', decision_note = 'Another claim was approved.',
             decided_by = auth.uid(), decided_at = now()
       where item_id = i.id and id <> p_claim and status = 'pending'
      returning claimant_id
    loop
      perform private.notify(o.claimant_id, i.id, 'claim_decision',
        'Your claim for "' || i.name || '" was rejected: another claim was approved.');
    end loop;
  end if;
  perform private.refresh_item_status(i.id);
end $$;

-- Confirm the handover after checking the claimant's ID.
create function public.release_item(p_claim uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.claim_requests; i public.items;
begin
  if not private.is_staff() then raise exception 'Staff only'; end if;
  select * into c from public.claim_requests where id = p_claim;
  if not found then raise exception 'Claim not found'; end if;
  select * into i from public.items where id = c.item_id for update;
  select * into c from public.claim_requests where id = p_claim for update;
  if c.claimant_id = auth.uid() or i.reporter_id = auth.uid() then
    raise exception 'You cannot release an item involving yourself';
  end if;
  if c.status <> 'approved' or i.status <> 'pending_claim' then
    raise exception 'Only an approved claim can be released';
  end if;
  update public.claim_requests
     set status = 'released', released_by = auth.uid(), released_at = now()
   where id = p_claim;
  update public.items set status = 'claimed' where id = i.id;
end $$;

create function public.submit_found_response(p_item uuid, p_message text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.items; v_id uuid;
begin
  if not private.is_active() then raise exception 'Not allowed'; end if;
  select * into i from public.items where id = p_item;
  if not found or i.report_type <> 'lost' or i.review_state <> 'approved' or i.status <> 'open' then
    raise exception 'This report is not accepting responses';
  end if;
  if i.reporter_id = auth.uid() then raise exception 'This is your own report'; end if;
  insert into public.found_responses (item_id, responder_id, message)
  values (p_item, auth.uid(), p_message) returning id into v_id;
  perform private.notify(i.reporter_id, i.id, 'found_response',
    'Someone says they found your "' || i.name || '".');
  return v_id;
end $$;

create function public.mark_recovered(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active() then raise exception 'Not allowed'; end if;
  update public.items set status = 'claimed'
  where id = p_item and report_type = 'lost' and status = 'open' and review_state = 'approved'
    and (reporter_id = auth.uid() or private.is_staff());
  if not found then raise exception 'This report cannot be marked as recovered'; end if;
end $$;

create function public.archive_item(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Staff only'; end if;
  update public.items set status = 'archived'
  where id = p_item and status in ('open','claimed');
  if not found then raise exception 'Resolve pending claims before archiving'; end if;
end $$;

create function public.restore_item(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Staff only'; end if;
  update public.items i set status =
    case when exists (select 1 from public.claim_requests c
                      where c.item_id = i.id and c.status = 'released')
         then 'claimed' else 'open' end
  where i.id = p_item and i.status = 'archived';
  if not found then raise exception 'Item is not archived'; end if;
end $$;

create function public.admin_set_user(p_user uuid, p_role text, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_role smallint;
begin
  if not private.is_admin() then raise exception 'Administrators only'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role or status'; end if;
  select id into v_role from public.roles where name = p_role;
  if v_role is null or p_active is null then raise exception 'Invalid role or status'; end if;
  update public.profiles set role_id = v_role, is_active = p_active where id = p_user;
  if not found then raise exception 'User not found'; end if;
end $$;

create function public.dashboard_counts()
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'Staff only'; end if;
  return (select json_build_object(
    'lost',    count(*) filter (where report_type = 'lost'  and status = 'open'),
    'found',   count(*) filter (where report_type = 'found' and status in ('open','pending_claim')),
    'claimed', count(*) filter (where status = 'claimed'),
    'pending_reviews', count(*) filter (where review_state = 'pending' and status = 'open'),
    'pending_claims', (select count(*) from public.claim_requests where status = 'pending'))
    from public.items);
end $$;

create function public.report_summary(p_from date, p_to date)
returns table (category text, lost bigint, found bigint, claimed bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrators only'; end if;
  return query
    select c.name,
           count(i.id) filter (where i.report_type = 'lost'),
           count(i.id) filter (where i.report_type = 'found'),
           count(i.id) filter (where i.status = 'claimed'
             or (i.status = 'archived' and exists (select 1 from public.item_status_history h
                 where h.item_id = i.id and h.new_status = 'claimed')))
    from public.categories c
    left join public.items i on i.category_id = c.id
      and i.event_date between p_from and p_to and i.review_state = 'approved'
    group by c.name order by 2 desc, c.name;
end $$;

-- Daily job: archive open items with no activity for the configured period.
create function private.archive_stale_items() returns void
language sql security definer set search_path = '' as $$
  update public.items set status = 'archived'
  where status = 'open' and updated_at < now() - make_interval(days =>
    coalesce((select (value #>> '{}')::int from public.system_settings
              where key = 'archive_days'), 90))
$$;

-- ---------- 6. PERMISSIONS (grants) -----------------------------------

revoke all on public.roles, public.profiles, public.categories, public.items,
  public.item_private_details, public.item_images, public.claim_requests,
  public.found_responses, public.notifications, public.item_status_history,
  public.activity_logs, public.system_settings from public, anon, authenticated;

grant all on public.roles, public.profiles, public.categories, public.items,
  public.item_private_details, public.item_images, public.claim_requests,
  public.found_responses, public.notifications, public.item_status_history,
  public.activity_logs, public.system_settings to service_role;

grant select on public.roles, public.profiles, public.categories, public.items,
  public.item_private_details, public.item_images, public.claim_requests,
  public.found_responses, public.notifications, public.item_status_history,
  public.activity_logs, public.system_settings to authenticated;

grant update (full_name, school_id_no) on public.profiles to authenticated;
grant insert (name, is_active), update (name, is_active) on public.categories to authenticated;
grant insert (category_id, report_type, name, description, location, event_date, reporter_id),
      update (category_id, name, description, location, event_date) on public.items to authenticated;
grant insert (item_id, hidden_marks, serial_no, storage_location),
      update (item_id, hidden_marks, serial_no, storage_location)
      on public.item_private_details to authenticated;
grant insert (item_id, storage_path), delete on public.item_images to authenticated;
grant update (status) on public.found_responses to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (key, value, updated_by), update (value, updated_by)
      on public.system_settings to authenticated;

revoke all on schema private from public;
revoke execute on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.my_role(), private.is_active(), private.is_staff(),
  private.is_admin(), private.can_view_item(uuid), private.can_edit_item(uuid),
  private.owns_item(uuid) to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'review_item(uuid,boolean,text)', 'submit_claim(uuid,text,text)', 'cancel_claim(uuid)',
    'decide_claim(uuid,boolean,text)', 'release_item(uuid)', 'submit_found_response(uuid,text)',
    'mark_recovered(uuid)', 'archive_item(uuid)', 'restore_item(uuid)',
    'admin_set_user(uuid,text,boolean)', 'dashboard_counts()', 'report_summary(date,date)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

-- ---------- 7. ROW LEVEL SECURITY -------------------------------------

alter table public.roles                enable row level security;
alter table public.profiles             enable row level security;
alter table public.categories           enable row level security;
alter table public.items                enable row level security;
alter table public.item_private_details enable row level security;
alter table public.item_images          enable row level security;
alter table public.claim_requests       enable row level security;
alter table public.found_responses      enable row level security;
alter table public.notifications        enable row level security;
alter table public.item_status_history  enable row level security;
alter table public.activity_logs        enable row level security;
alter table public.system_settings      enable row level security;

create policy roles_read on public.roles for select to authenticated using (private.is_active());

-- A deactivated user can still read their own profile, so the app can tell them.
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.is_staff());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() and private.is_active())
  with check (id = auth.uid());

create policy categories_read on public.categories for select to authenticated
  using (private.is_active());
create policy categories_insert on public.categories for insert to authenticated
  with check (private.is_admin());
create policy categories_update on public.categories for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- Written against the row itself so that "insert ... returning" works.
create policy items_read on public.items for select to authenticated
  using (private.is_active() and (
    private.is_staff() or reporter_id = auth.uid()
    or (review_state = 'approved' and status <> 'archived')
    or private.can_view_item(id)));
create policy items_insert on public.items for insert to authenticated
  with check (private.is_active() and reporter_id = auth.uid());
create policy items_update on public.items for update to authenticated
  using (private.can_edit_item(id)) with check (private.is_active());

create policy private_read on public.item_private_details for select to authenticated
  using (private.is_active() and (private.is_staff() or private.owns_item(item_id)));
create policy private_insert on public.item_private_details for insert to authenticated
  with check (private.can_edit_item(item_id));
create policy private_update on public.item_private_details for update to authenticated
  using (private.can_edit_item(item_id)) with check (private.can_edit_item(item_id));

create policy images_read on public.item_images for select to authenticated
  using (private.can_view_item(item_id));
create policy images_insert on public.item_images for insert to authenticated
  with check (private.can_edit_item(item_id)
              and storage_path like auth.uid()::text || '/' || item_id::text || '/%');
create policy images_delete on public.item_images for delete to authenticated
  using (private.can_edit_item(item_id));

create policy claims_read on public.claim_requests for select to authenticated
  using (private.is_active() and (claimant_id = auth.uid() or private.is_staff()));

create policy responses_read on public.found_responses for select to authenticated
  using (private.is_active() and (
    responder_id = auth.uid() or private.is_staff() or private.owns_item(item_id)));
create policy responses_update on public.found_responses for update to authenticated
  using (private.is_staff()) with check (private.is_staff());

create policy notif_read on public.notifications for select to authenticated
  using (user_id = auth.uid() and private.is_active());
create policy notif_update on public.notifications for update to authenticated
  using (user_id = auth.uid() and private.is_active()) with check (user_id = auth.uid());

create policy history_read on public.item_status_history for select to authenticated
  using (private.is_staff());
create policy logs_read on public.activity_logs for select to authenticated
  using (private.is_admin());

create policy settings_read on public.system_settings for select to authenticated
  using (private.is_active());
create policy settings_insert on public.system_settings for insert to authenticated
  with check (private.is_admin());
create policy settings_update on public.system_settings for update to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- ---------- 8. IMAGE STORAGE ------------------------------------------
-- Upload paths:  item-photos/<user id>/<item id>/<file>
--                claim-proofs/<user id>/<file>

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('item-photos',  'item-photos',  false, 5242880, array['image/jpeg','image/png','image/webp']),
  ('claim-proofs', 'claim-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy lf_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('item-photos','claim-proofs') and private.is_active()
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy lf_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'item-photos' and private.is_active() and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.item_images im
               where im.storage_path = objects.name and private.can_view_item(im.item_id))));

create policy lf_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'item-photos' and private.is_active() and (
    private.is_staff()
    or ((storage.foldername(name))[1] = auth.uid()::text
        and not exists (select 1 from public.item_images im where im.storage_path = objects.name))));

create policy lf_proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'claim-proofs' and private.is_active() and (
    private.is_staff() or (storage.foldername(name))[1] = auth.uid()::text));

create policy lf_proofs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'claim-proofs' and private.is_active() and (
    private.is_admin()
    or ((storage.foldername(name))[1] = auth.uid()::text
        and not exists (select 1 from public.claim_requests c where c.proof_path = objects.name))));

-- ---------- 9. REALTIME -----------------------------------------------

alter publication supabase_realtime add table
  public.notifications, public.claim_requests, public.items;

-- ---------- 10. STARTING DATA -----------------------------------------

insert into public.categories (name) values
  ('Electronics'), ('School Supplies'), ('Clothing'), ('Bags and Accessories'),
  ('Identification Cards'), ('Books and Documents'), ('Personal Belongings'), ('Others');

insert into public.system_settings (key, value) values
  ('archive_days', '90'), ('max_images_per_item', '3');

-- ---------- 11. DAILY ARCHIVE JOB (18:00 UTC = 2:00 AM Philippines) ----

create extension if not exists pg_cron;
select cron.schedule('archive-stale-items', '0 18 * * *', 'select private.archive_stale_items()');

commit;
