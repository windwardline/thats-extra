-- Companies, their office users, GCs and jobs, the event history, and request
-- limits. The server is the only client. It signs in as app_server and names
-- its scope in each transaction:
--
--   app.scope       'company', 'owner' or 'signin'
--   app.company_id  the company, when the scope is 'company'
--   app.email       the address signing in, when the scope is 'signin'
--
-- With no scope set, every table with company records reads as empty. Request
-- limits (rate_counters) hold no company records and need no scope.

-- Gets its password outside the repository. Roles belong to the whole server,
-- so another database (a parallel test) may already have made it.
do $$
begin
  create role app_server nologin;
  -- A stuck query or an abandoned transaction must not hold its locks.
  alter role app_server set statement_timeout = '8s';
  alter role app_server set idle_in_transaction_session_timeout = '15s';
exception when duplicate_object or unique_violation then null;
end $$;

create schema app;
grant usage on schema app to app_server;
grant usage on schema public to app_server;

create function app.scope() returns text
  language sql stable set search_path = ''
  as $$ select coalesce(current_setting('app.scope', true), '') $$;

create function app.in_company(company uuid) returns boolean
  language sql stable set search_path = ''
  as $$
    select app.scope() = 'company'
       and company = nullif(current_setting('app.company_id', true), '')::uuid
  $$;

create function app.signing_in(email text) returns boolean
  language sql stable set search_path = ''
  as $$ select app.scope() = 'signin' and email = nullif(current_setting('app.email', true), '') $$;

revoke all on function app.scope() from public;
revoke all on function app.signing_in(text) from public;
revoke all on function app.in_company(uuid) from public;
grant execute on function app.scope() to app_server;
grant execute on function app.in_company(uuid) to app_server;
grant execute on function app.signing_in(text) to app_server;

create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  suspended_at timestamptz
);

create table office_users (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
-- One company per address, for as long as the person is not removed.
create unique index office_users_active_email on office_users (email) where removed_at is null;
create index office_users_company on office_users (company_id);

create table gcs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
create unique index gcs_company_name on gcs (company_id, lower(name));

create table jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  gc_id uuid not null,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 120),
  trade text not null check (trade in ('electrical', 'hvac')),
  time_zone text not null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (company_id, id),
  foreign key (company_id, gc_id) references gcs (company_id, id)
);
create index jobs_company_gc on jobs (company_id, gc_id);

create table events (
  id bigint generated always as identity primary key,
  company_id uuid not null references companies (id),
  job_id uuid,
  kind text not null,
  actor_kind text not null check (actor_kind in ('owner', 'office')),
  actor_label text not null,
  detail jsonb not null default '{}',
  -- Not now(), which is when the transaction began: one that waited its turn
  -- would be written after the change it followed, with an earlier time.
  at timestamptz not null default clock_timestamp(),
  foreign key (company_id, job_id) references jobs (company_id, id)
);
create index events_company_job on events (company_id, job_id);

create table rate_counters (
  bucket text not null,
  key_hash text not null,
  window_start timestamptz not null,
  hits integer not null,
  primary key (bucket, key_hash, window_start)
);
create index rate_counters_window on rate_counters (window_start);

-- Nothing reaches these tables through the Data API. One statement per table:
-- the fleet's grants check reads them that way.
revoke all on table companies from anon, authenticated, service_role;
revoke all on table office_users from anon, authenticated, service_role;
revoke all on table gcs from anon, authenticated, service_role;
revoke all on table jobs from anon, authenticated, service_role;
revoke all on table events from anon, authenticated, service_role;
revoke all on table rate_counters from anon, authenticated, service_role;
revoke all on sequence events_id_seq from anon, authenticated, service_role;

-- No delete on records, and no update on events: the app cannot rewrite history.
grant select, insert, update on table companies to app_server;
grant select, insert, update on table office_users to app_server;
grant select, insert on table gcs to app_server;
grant select, insert, update on table jobs to app_server;
grant select, insert on table events to app_server;
grant select, insert, update, delete on table rate_counters to app_server;

alter table companies enable row level security;
alter table office_users enable row level security;
alter table gcs enable row level security;
alter table jobs enable row level security;
alter table events enable row level security;
alter table rate_counters enable row level security;

create policy companies_read on companies for select to app_server
  using (
    app.in_company(id)
    or app.scope() = 'owner'
    or exists (select 1 from office_users u where u.company_id = companies.id and app.signing_in(u.email))
  );
create policy companies_add on companies for insert to app_server
  with check (app.scope() = 'owner');
create policy companies_change on companies for update to app_server
  using (app.scope() = 'owner') with check (app.scope() = 'owner');

create policy office_users_read on office_users for select to app_server
  using (
    app.in_company(company_id)
    or app.scope() = 'owner'
    or (app.signing_in(email) and removed_at is null)
  );
create policy office_users_add on office_users for insert to app_server
  with check (app.in_company(company_id) or app.scope() = 'owner');
create policy office_users_change on office_users for update to app_server
  using (app.in_company(company_id) or app.scope() = 'owner')
  with check (app.in_company(company_id) or app.scope() = 'owner');

create policy gcs_own on gcs for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));

create policy jobs_own on jobs for all to app_server
  using (app.in_company(company_id)) with check (app.in_company(company_id));

create policy events_read on events for select to app_server
  using (app.in_company(company_id));
create policy events_add on events for insert to app_server
  with check (app.in_company(company_id) or app.scope() = 'owner');

create policy rate_counters_all on rate_counters for all to app_server
  using (true) with check (true);
