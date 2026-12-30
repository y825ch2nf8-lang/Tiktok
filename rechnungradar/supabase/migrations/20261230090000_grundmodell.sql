-- RechnungRadar AI: Tabellen
-- Jede Zeile gehört zu genau einem Unternehmen (company_id). Zusammengesetzte Fremdschlüssel sorgen dafür,
-- dass z. B. ein Dokument nie zu einem Projekt eines anderen Unternehmens gehören kann.

create schema if not exists private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null default '',
  created_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  projects_plus boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index company_members_user on public.company_members (user_id);

create table public.company_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  role text not null check (role in ('admin', 'member')),
  -- Nur der Prüfwert. Der Code selbst steht ausschließlich im Einladungslink.
  token_hash bytea not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null
);
create index company_invitations_company on public.company_invitations (company_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  start_date date,
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'archived')),
  hourly_rate numeric(10, 2) check (hourly_rate > 0),
  last_reviewed_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id)
);
create index projects_company on public.projects (company_id, created_at desc);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  kind text not null check (kind in ('offer', 'order', 'change', 'email', 'timesheet', 'invoice', 'other')),
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (char_length(mime_type) <= 160),
  size_bytes integer not null check (size_bytes between 0 and 20971520),
  -- Aufbau: Unternehmen/Projekt/Dokument/Dateiname. null bei eingefügtem Text.
  storage_path text unique check (
    storage_path is null
    or starts_with(storage_path, company_id::text || '/' || project_id::text || '/' || id::text || '/')
  ),
  extraction_status text not null check (extraction_status in ('done', 'no_text', 'failed')),
  extraction_note text check (char_length(extraction_note) <= 600),
  extracted_text text not null default '' check (char_length(extracted_text) <= 400000),
  facts jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object' and pg_column_size(facts) < 4096),
  uploaded_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (project_id, company_id) references public.projects (id, company_id) on delete cascade
);
create index documents_project on public.documents (project_id);
create index documents_company on public.documents (company_id, created_at desc);

create table public.analysis_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  engine text not null check (engine in ('rules', 'openai')),
  model text check (char_length(model) <= 120),
  status text not null default 'running' check (status in ('running', 'finished', 'failed')),
  document_count integer not null default 0,
  finding_count integer not null default 0,
  notes jsonb not null default '[]'::jsonb check (jsonb_typeof(notes) = 'array'),
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (project_id, company_id) references public.projects (id, company_id) on delete cascade
);
create index analysis_runs_company on public.analysis_runs (company_id, started_at desc);
create index analysis_runs_project on public.analysis_runs (project_id, started_at desc);

-- Zählt KI-Prüfungen für das Stundenlimit. Absichtlich ohne Verweise auf andere Tabellen: Sonst ließe sich der Zähler
-- zurücksetzen, indem man das Projekt oder das Unternehmen löscht. Einträge verschwinden nach einem Tag.
create table private.ai_usage (
  company_id uuid not null,
  user_id uuid not null,
  used_at timestamptz not null default now()
);
create index ai_usage_used_at on private.ai_usage (used_at);

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  run_id uuid not null references public.analysis_runs (id) on delete cascade,
  engine text not null check (engine in ('rules', 'openai')),
  category text not null check (
    category in ('unbilled_extra', 'extra_hours', 'scope_change', 'offer_invoice_deviation', 'missing_position', 'unclear')
  ),
  title text not null check (char_length(title) between 1 and 300),
  what_found text not null check (char_length(what_found) <= 4000),
  why_notable text not null check (char_length(why_notable) <= 4000),
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array'),
  amount numeric(14, 2),
  amount_basis text not null default '' check (char_length(amount_basis) <= 2000),
  direction text not null check (direction in ('underbilled', 'overbilled', 'unknown')),
  confidence smallint not null check (confidence between 0 and 100),
  confidence_reason text not null default '' check (char_length(confidence_reason) <= 2000),
  -- Erkennt denselben Hinweis bei einer erneuten Prüfung wieder.
  fingerprint text not null,
  -- Ab hier entscheidet ausschließlich ein Mensch.
  status text not null default 'open' check (status in ('open', 'confirmed', 'rejected', 'unclear')),
  confirmed_amount numeric(14, 2),
  decision_note text not null default '' check (char_length(decision_note) <= 2000),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (project_id, company_id) references public.projects (id, company_id) on delete cascade
);
create index findings_company on public.findings (company_id, created_at desc);
create index findings_project on public.findings (project_id, status);
create index findings_evidence on public.findings using gin (evidence jsonb_path_ops);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  project_id uuid not null,
  finding_id uuid references public.findings (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done')),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  due_date date,
  assignee_id uuid,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (project_id, company_id) references public.projects (id, company_id) on delete cascade,
  -- Zugewiesen werden kann nur, wer zum Unternehmen gehört.
  foreign key (company_id, assignee_id) references public.company_members (company_id, user_id)
    on delete set null (assignee_id)
);
create index tasks_company on public.tasks (company_id, due_date);
create index tasks_project on public.tasks (project_id);

create table public.project_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  project_id uuid,
  kind text not null check (kind in ('appointment', 'deadline')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  event_date date not null,
  event_time time,
  note text not null default '' check (char_length(note) <= 2000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (project_id, company_id) references public.projects (id, company_id) on delete cascade
);
create index project_events_company on public.project_events (company_id, event_date);

create table public.activities (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  project_id uuid,
  type text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (project_id, company_id) references public.projects (id, company_id) on delete set null (project_id)
);
create index activities_company on public.activities (company_id, created_at desc);
