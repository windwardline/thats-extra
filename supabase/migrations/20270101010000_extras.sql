-- Extras: work a GC asked for, the superintendent's answer, and what was billed.
-- Every table follows the rules in the foundation migration: company_id on each
-- row, row-level security by scope, and no delete.

alter table events drop constraint events_actor_kind_check;
alter table events add constraint events_actor_kind_check
  check (actor_kind in ('owner', 'office', 'crew', 'gc'));

create table extras (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  job_id uuid not null,
  number integer not null check (number > 0),
  version integer not null default 1 check (version > 0),
  status text not null default 'not_sent'
    check (status in ('not_sent', 'waiting', 'confirmed', 'disputed', 'void')),
  -- The request: frozen while a link is out, and changed only by a new version.
  request text not null check (char_length(request) between 1 and 1000),
  asked_by text not null check (char_length(asked_by) between 1 and 120),
  location text not null default '' check (char_length(location) <= 160),
  -- Job notes: never shown to the GC.
  logged_by text not null check (char_length(logged_by) between 1 and 120),
  labor text not null default '' check (char_length(labor) <= 500),
  material text not null default '' check (char_length(material) <= 500),
  started boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  void_reason text,
  -- The office reworded it, so it no longer reads as the crew wrote it.
  corrected_at timestamptz,
  unique (company_id, id),
  unique (job_id, number),
  foreign key (company_id, job_id) references jobs (company_id, id)
);
create index extras_company_job on extras (company_id, job_id);

alter table events add column extra_id uuid;
alter table events add foreign key (company_id, extra_id) references extras (company_id, id);
create index events_company_extra on events (company_id, extra_id);

-- Only a fingerprint of each link is kept, so this table opens nothing.
create table crew_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  job_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  foreign key (company_id, job_id) references jobs (company_id, id)
);
create unique index crew_links_one_live on crew_links (job_id) where revoked_at is null;
create index crew_links_company_job on crew_links (company_id, job_id);

create table confirmations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  extra_id uuid not null,
  version integer not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  -- Exactly what the page showed: wording, who asked, job, and the statement.
  shown jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  opened_at timestamptz,
  answer text check (answer in ('confirmed', 'disputed')),
  answered_at timestamptz,
  answered_name text check (char_length(answered_name) between 1 and 120),
  reason text check (char_length(reason) between 1 and 500),
  ip text,
  browser text check (char_length(browser) <= 400),
  check ((answer is null) = (answered_at is null)),
  check ((answer is null) = (answered_name is null)),
  check (answer is distinct from 'disputed' or reason is not null),
  foreign key (company_id, extra_id) references extras (company_id, id)
);
create unique index confirmations_one_live on confirmations (extra_id) where revoked_at is null;
create index confirmations_company_extra on confirmations (company_id, extra_id);

-- What was shown, and the answer to it, are written once.
create function app.keep_answer() returns trigger
  language plpgsql set search_path = ''
  as $$
  begin
    if (new.id, new.company_id, new.extra_id, new.version, new.token_hash, new.shown, new.created_at)
         is distinct from (old.id, old.company_id, old.extra_id, old.version, old.token_hash, old.shown, old.created_at)
       or (old.answer is not null
           and (new.answer, new.answered_at, new.answered_name, new.reason, new.ip, new.browser)
             is distinct from (old.answer, old.answered_at, old.answered_name, old.reason, old.ip, old.browser)) then
      raise exception 'a recorded answer cannot be changed';
    end if;
    return new;
  end $$;
revoke all on function app.keep_answer() from public;
create trigger confirmations_keep_answer before update on confirmations
  for each row execute function app.keep_answer();

create table billing_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  extra_id uuid not null,
  kind text not null check (kind in ('submitted', 'approved', 'rejected', 'paid')),
  amount_cents bigint not null check (amount_cents between 0 and 99999999999),
  dated date not null,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default clock_timestamp(),
  -- A mistake is struck out, not erased.
  struck_at timestamptz,
  foreign key (company_id, extra_id) references extras (company_id, id)
);
create index billing_entries_company_extra on billing_entries (company_id, extra_id);

create table change_orders (
  extra_id uuid primary key,
  company_id uuid not null references companies (id),
  version integer not null,
  status text not null,
  title text not null check (char_length(title) between 1 and 160),
  scope text not null check (char_length(scope) between 1 and 6000),
  labor text not null default '' check (char_length(labor) <= 1000),
  material text not null default '' check (char_length(material) <= 1000),
  schedule text not null default '' check (char_length(schedule) <= 1000),
  amount_cents bigint check (amount_cents between 0 and 99999999999),
  updated_at timestamptz not null default clock_timestamp(),
  foreign key (company_id, extra_id) references extras (company_id, id)
);
create index change_orders_company on change_orders (company_id);

revoke all on table extras from anon, authenticated, service_role;
revoke all on table crew_links from anon, authenticated, service_role;
revoke all on table confirmations from anon, authenticated, service_role;
revoke all on table billing_entries from anon, authenticated, service_role;
revoke all on table change_orders from anon, authenticated, service_role;

grant select, insert, update on table extras to app_server;
grant select, insert, update on table crew_links to app_server;
grant select, insert, update on table confirmations to app_server;
grant select, insert, update on table billing_entries to app_server;
grant select, insert, update on table change_orders to app_server;

alter table extras enable row level security;
alter table crew_links enable row level security;
alter table confirmations enable row level security;
alter table billing_entries enable row level security;
alter table change_orders enable row level security;

create policy extras_own on extras for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));
create policy crew_links_own on crew_links for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));
create policy confirmations_own on confirmations for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));
create policy billing_entries_own on billing_entries for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));
create policy change_orders_own on change_orders for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));

-- Someone holding a link, before there is a company to name: scope 'link' reads
-- the one row whose fingerprint is in app.link_hash, and nothing else.
create function app.holds_link(hash text) returns boolean
  language sql stable set search_path = ''
  as $$ select app.scope() = 'link' and hash = nullif(current_setting('app.link_hash', true), '') $$;
revoke all on function app.holds_link(text) from public;
grant execute on function app.holds_link(text) to app_server;

create policy crew_links_held on crew_links for select to app_server using (app.holds_link(token_hash));
create policy confirmations_held on confirmations for select to app_server using (app.holds_link(token_hash));
