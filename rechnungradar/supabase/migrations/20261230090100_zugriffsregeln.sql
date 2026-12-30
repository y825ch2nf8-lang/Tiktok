-- Zugriffsregeln (Row Level Security)
-- Grundsatz: Ohne ausdrückliche Erlaubnis ist alles verboten. „anon“ (nicht angemeldet) bekommt nichts.

-- Hilfsfunktionen laufen mit erhöhten Rechten, damit die Regeln sich nicht gegenseitig aufrufen.
-- Sie liegen in „private“ und sind deshalb nicht über die Schnittstelle erreichbar.
create function private.my_company_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.company_members where user_id = (select auth.uid());
$$;

create function private.has_role(target uuid, allowed text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members
    where company_id = target and user_id = (select auth.uid()) and role = any (allowed)
  );
$$;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.my_company_ids(), private.has_role(uuid, text[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.company_invitations enable row level security;
alter table public.projects enable row level security;
alter table public.documents enable row level security;
alter table public.analysis_runs enable row level security;
alter table public.findings enable row level security;
alter table public.tasks enable row level security;
alter table public.project_events enable row level security;
alter table public.activities enable row level security;
alter table private.ai_usage enable row level security;
revoke all on private.ai_usage from public, anon, authenticated;

-- Rechte auf Tabellen und Spalten. Was hier fehlt, lässt sich auch mit gültiger Anmeldung nicht ändern.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.profiles, public.companies, public.company_members, public.projects, public.documents,
  public.analysis_runs, public.findings, public.tasks, public.project_events, public.activities to authenticated;
grant select (id, company_id, email, role, created_at, expires_at, accepted_at) on public.company_invitations to authenticated;

grant update (full_name) on public.profiles to authenticated;
grant update (name, projects_plus) on public.companies to authenticated;
grant delete on public.companies to authenticated;
grant update (role) on public.company_members to authenticated;
grant delete on public.company_members, public.company_invitations to authenticated;

grant insert (id, company_id, name, customer_name, description, start_date, status, hourly_rate)
  on public.projects to authenticated;
grant update (name, customer_name, description, start_date, status, hourly_rate) on public.projects to authenticated;
grant delete on public.projects to authenticated;

grant insert (id, company_id, project_id, kind, file_name, mime_type, size_bytes, storage_path,
  extraction_status, extraction_note, extracted_text, facts) on public.documents to authenticated;
grant update (kind, extraction_status, extraction_note, extracted_text, facts) on public.documents to authenticated;
grant delete on public.documents to authenticated;

-- Hinweise: Nur die Entscheidung ist änderbar, nie der Befund selbst.
grant update (status, confirmed_amount, decision_note) on public.findings to authenticated;

grant insert (id, company_id, project_id, finding_id, title, description, status, priority, due_date, assignee_id)
  on public.tasks to authenticated;
grant update (project_id, title, description, status, priority, due_date, assignee_id) on public.tasks to authenticated;
grant delete on public.tasks to authenticated;

grant insert (id, company_id, project_id, kind, title, event_date, event_time, note) on public.project_events to authenticated;
grant update (project_id, kind, title, event_date, event_time, note) on public.project_events to authenticated;
grant delete on public.project_events to authenticated;

-- Profile: das eigene und die der Kolleginnen und Kollegen
create policy "Eigenes Profil und Teamprofile lesen" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.company_members m
      where m.user_id = profiles.id and m.company_id in (select private.my_company_ids())
    )
  );
create policy "Eigenes Profil ändern" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Unternehmen
create policy "Mitglieder lesen ihr Unternehmen" on public.companies for select to authenticated
  using (id in (select private.my_company_ids()));
create policy "Verwaltung ändert das Unternehmen" on public.companies for update to authenticated
  using (private.has_role(id, array['owner', 'admin'])) with check (private.has_role(id, array['owner', 'admin']));
create policy "Inhaber löschen das Unternehmen" on public.companies for delete to authenticated
  using (private.has_role(id, array['owner']));

-- Mitglieder. Wer was darf, prüft zusätzlich private.guard_member_change.
create policy "Mitglieder sehen das Team" on public.company_members for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Verwaltung ändert Rollen" on public.company_members for update to authenticated
  using (private.has_role(company_id, array['owner', 'admin']))
  with check (private.has_role(company_id, array['owner', 'admin']));
create policy "Verwaltung entfernt, jeder darf gehen" on public.company_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.has_role(company_id, array['owner', 'admin']));

create policy "Verwaltung sieht Einladungen" on public.company_invitations for select to authenticated
  using (private.has_role(company_id, array['owner', 'admin']));
create policy "Verwaltung widerruft Einladungen" on public.company_invitations for delete to authenticated
  using (private.has_role(company_id, array['owner', 'admin']));

-- Projekte
create policy "Projekte lesen" on public.projects for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Projekte anlegen" on public.projects for insert to authenticated
  with check (company_id in (select private.my_company_ids()));
create policy "Projekte ändern" on public.projects for update to authenticated
  using (company_id in (select private.my_company_ids())) with check (company_id in (select private.my_company_ids()));
create policy "Projekte löschen: Verwaltung oder wer es angelegt hat" on public.projects for delete to authenticated
  using (
    private.has_role(company_id, array['owner', 'admin'])
    or (created_by = (select auth.uid()) and company_id in (select private.my_company_ids()))
  );

-- Dokumente
create policy "Dokumente lesen" on public.documents for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Dokumente anlegen" on public.documents for insert to authenticated
  with check (company_id in (select private.my_company_ids()));
create policy "Dokumente ändern" on public.documents for update to authenticated
  using (company_id in (select private.my_company_ids())) with check (company_id in (select private.my_company_ids()));
-- Dieselbe Regel wie private.can_delete_file. Sonst wäre die Datei weg und der Eintrag noch da.
create policy "Dokumente löschen" on public.documents for delete to authenticated
  using (
    private.has_role(company_id, array['owner', 'admin'])
    or (
      company_id in (select private.my_company_ids())
      and (
        uploaded_by = (select auth.uid())
        or exists (select 1 from public.projects p where p.id = project_id and p.created_by = (select auth.uid()))
      )
    )
  );

-- Prüfungen und Hinweise entstehen nur über die Funktionen in der nächsten Migration.
create policy "Prüfungen lesen" on public.analysis_runs for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Hinweise lesen" on public.findings for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Über Hinweise entscheiden" on public.findings for update to authenticated
  using (company_id in (select private.my_company_ids())) with check (company_id in (select private.my_company_ids()));

-- Aufgaben, Termine, Aktivitäten
create policy "Aufgaben lesen" on public.tasks for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Aufgaben anlegen" on public.tasks for insert to authenticated
  with check (company_id in (select private.my_company_ids()));
create policy "Aufgaben ändern" on public.tasks for update to authenticated
  using (company_id in (select private.my_company_ids())) with check (company_id in (select private.my_company_ids()));
create policy "Aufgaben löschen" on public.tasks for delete to authenticated
  using (company_id in (select private.my_company_ids()));

create policy "Termine lesen" on public.project_events for select to authenticated
  using (company_id in (select private.my_company_ids()));
create policy "Termine anlegen" on public.project_events for insert to authenticated
  with check (company_id in (select private.my_company_ids()));
create policy "Termine ändern" on public.project_events for update to authenticated
  using (company_id in (select private.my_company_ids())) with check (company_id in (select private.my_company_ids()));
create policy "Termine löschen" on public.project_events for delete to authenticated
  using (company_id in (select private.my_company_ids()));

create policy "Aktivitäten lesen" on public.activities for select to authenticated
  using (company_id in (select private.my_company_ids()));
