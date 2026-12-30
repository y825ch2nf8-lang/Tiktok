-- Automatik (Trigger) und erlaubte Abläufe (Funktionen)

-- Profil zu jedem neuen Konto ------------------------------------------------
create function private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), coalesce(new.email, ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
create trigger sync_profile after insert or update of email on auth.users
  for each row execute function private.sync_profile();

-- Zeitstempel und Entscheidungen ---------------------------------------------
create function private.touch_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger touch_project before update on public.projects
  for each row execute function private.touch_project();

create function private.stamp_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status <> 'done' then new.completed_at := now(); end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger stamp_task before insert or update on public.tasks
  for each row execute function private.stamp_task();

-- Wer wann entschieden hat, trägt die Datenbank ein. Der Browser kann das nicht fälschen.
create function private.stamp_decision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status <> 'confirmed' then new.confirmed_amount := null; end if;
  if new.status = 'open' then
    new.decided_by := null;
    new.decided_at := null;
    new.decision_note := '';
  else
    new.decided_by := auth.uid();
    new.decided_at := now();
  end if;
  return new;
end;
$$;
create trigger stamp_decision before update of status, confirmed_amount, decision_note on public.findings
  for each row execute function private.stamp_decision();

-- Rollen: Nur Inhaber vergeben oder entziehen die Inhaberrolle, und einer muss immer bleiben.
create function private.guard_member_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Beim Löschen des ganzen Unternehmens oder Kontos greifen diese Regeln nicht.
  if not exists (select 1 from public.companies where id = old.company_id) then return coalesce(new, old); end if;

  if auth.uid() is not null and old.user_id <> auth.uid()
     and (old.role = 'owner' or (tg_op = 'UPDATE' and new.role = 'owner'))
     and not private.has_role(old.company_id, array['owner']) then
    raise exception 'owner_only' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.role = 'owner' and old.role <> 'owner' and auth.uid() is not null
     and not private.has_role(old.company_id, array['owner']) then
    raise exception 'owner_only' using errcode = '42501';
  end if;

  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner') then
    -- Sperrt das Unternehmen kurz, damit nicht zwei Inhaber gleichzeitig gehen.
    perform 1 from public.companies where id = old.company_id for update;
    if not exists (
      select 1 from public.company_members
      where company_id = old.company_id and role = 'owner' and user_id <> old.user_id
    ) then
      raise exception 'last_owner' using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
create trigger guard_member_change before update or delete on public.company_members
  for each row execute function private.guard_member_change();

-- Offene Hinweise auf ein gelöschtes Dokument sind nicht mehr prüfbar. Entschiedene bleiben als Nachweis.
create function private.drop_findings_of_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.findings
  where project_id = old.project_id and status = 'open'
    and evidence @> jsonb_build_array(jsonb_build_object('documentId', old.id));
  return old;
end;
$$;
create trigger drop_findings_of_document after delete on public.documents
  for each row execute function private.drop_findings_of_document();

-- Aktivitäten ----------------------------------------------------------------
create function private.log_activity(company uuid, project uuid, kind text, details jsonb) returns void
language sql security definer set search_path = '' as $$
  -- Wird gerade das ganze Unternehmen gelöscht, gibt es nichts mehr zu protokollieren.
  insert into public.activities (company_id, project_id, type, actor_id, payload)
  select company, project, kind, auth.uid(), details
  where exists (select 1 from public.companies where id = company);
$$;

create function private.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  case tg_table_name
    when 'projects' then
      if tg_op = 'INSERT' then
        perform private.log_activity(new.company_id, new.id, 'project_created', jsonb_build_object('name', new.name));
      elsif tg_op = 'UPDATE' and new.status <> old.status then
        perform private.log_activity(new.company_id, new.id, 'project_status_changed',
          jsonb_build_object('name', new.name, 'status', new.status));
      elsif tg_op = 'DELETE' then
        perform private.log_activity(old.company_id, null, 'project_deleted', jsonb_build_object('name', old.name));
      end if;
    when 'documents' then
      if tg_op = 'INSERT' then
        perform private.log_activity(new.company_id, new.project_id, 'document_added',
          jsonb_build_object('name', new.file_name, 'kind', new.kind));
      elsif exists (select 1 from public.projects where id = old.project_id) then
        perform private.log_activity(old.company_id, old.project_id, 'document_deleted',
          jsonb_build_object('name', old.file_name));
      end if;
    when 'findings' then
      if new.status <> old.status and new.status <> 'open' then
        perform private.log_activity(new.company_id, new.project_id, 'finding_decided',
          jsonb_build_object('title', new.title, 'status', new.status, 'amount', new.confirmed_amount));
      end if;
    when 'tasks' then
      if tg_op = 'INSERT' then
        perform private.log_activity(new.company_id, new.project_id, 'task_created', jsonb_build_object('title', new.title));
      elsif new.status = 'done' and old.status <> 'done' then
        perform private.log_activity(new.company_id, new.project_id, 'task_completed', jsonb_build_object('title', new.title));
      end if;
    when 'company_members' then
      perform private.log_activity(new.company_id, null, 'member_joined',
        jsonb_build_object('name', (select full_name from public.profiles where id = new.user_id)));
  end case;
  return null;
end;
$$;
create trigger log_change after insert or update or delete on public.projects for each row execute function private.log_change();
create trigger log_change after insert or delete on public.documents for each row execute function private.log_change();
create trigger log_change after update of status on public.findings for each row execute function private.log_change();
create trigger log_change after insert or update of status on public.tasks for each row execute function private.log_change();
create trigger log_change after insert on public.company_members for each row execute function private.log_change();

-- Unternehmen anlegen und beitreten ------------------------------------------
create function public.create_company(company_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  created uuid;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if (select count(*) from public.company_members where user_id = me and role = 'owner') >= 20 then
    raise exception 'too_many_companies' using errcode = 'P0001';
  end if;
  insert into public.companies (name, created_by) values (btrim(company_name), me) returning id into created;
  insert into public.company_members (company_id, user_id, role) values (created, me, 'owner');
  return created;
end;
$$;

create function public.create_invitation(target_company uuid, invite_role text, invite_email text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.has_role(target_company, array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if (select count(*) from public.company_invitations
      where company_id = target_company and accepted_at is null and expires_at > now()) >= 50 then
    raise exception 'too_many_invitations' using errcode = 'P0001';
  end if;
  insert into public.company_invitations (company_id, role, email, token_hash, created_by)
  values (target_company, invite_role, nullif(lower(btrim(invite_email)), ''), sha256(convert_to(token, 'UTF8')), auth.uid());
  return token;
end;
$$;

create function private.valid_invitation(token text) returns public.company_invitations
language sql stable security definer set search_path = '' as $$
  select * from public.company_invitations
  where token_hash = sha256(convert_to(token, 'UTF8')) and accepted_at is null and expires_at > now();
$$;

create function public.preview_invitation(token text) returns table (company_name text, role text)
language sql stable security definer set search_path = '' as $$
  select c.name, i.role
  from private.valid_invitation(token) i join public.companies c on c.id = i.company_id
  where auth.uid() is not null;
$$;

create function public.accept_invitation(token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  invitation public.company_invitations;
begin
  if me is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select * into invitation from public.company_invitations
  where token_hash = sha256(convert_to(token, 'UTF8')) and accepted_at is null and expires_at > now()
  for update;
  if invitation.id is null then raise exception 'invitation_invalid' using errcode = 'P0001'; end if;
  if invitation.email is not null and not exists (
    select 1 from auth.users where id = me and lower(email) = invitation.email and email_confirmed_at is not null
  ) then
    raise exception 'invitation_other_email' using errcode = 'P0001';
  end if;
  insert into public.company_members (company_id, user_id, role) values (invitation.company_id, me, invitation.role)
  on conflict do nothing;
  update public.company_invitations set accepted_at = now(), accepted_by = me where id = invitation.id;
  return invitation.company_id;
end;
$$;

-- Prüfung starten und Ergebnis speichern -------------------------------------
-- Begrenzt die KI-Prüfungen pro Stunde, damit niemand hohe Kosten auslösen kann. Gezählt wird pro Unternehmen und
-- pro Person, so hilft es auch nicht, immer neue Unternehmen anzulegen.
create function public.start_analysis_run(target_project uuid, run_engine text, run_model text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  company uuid;
  created uuid;
begin
  select company_id into company from public.projects
  where id = target_project and company_id in (select private.my_company_ids())
  for update;
  if company is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if exists (
    select 1 from public.analysis_runs
    where project_id = target_project and status = 'running' and started_at > now() - interval '5 minutes'
  ) then
    raise exception 'run_in_progress' using errcode = 'P0001';
  end if;
  if run_engine = 'openai' then
    perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0)); -- viele gleichzeitige Aufrufe der Reihe nach
    delete from private.ai_usage where used_at < now() - interval '1 day';
    if (select count(*) from private.ai_usage u where u.company_id = company and u.used_at > now() - interval '1 hour') >= 30
      or (select count(*) from private.ai_usage u where u.user_id = auth.uid() and u.used_at > now() - interval '1 hour') >= 30 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
    insert into private.ai_usage (company_id, user_id) values (company, auth.uid());
  end if;
  insert into public.analysis_runs (company_id, project_id, engine, model, started_by)
  values (company, target_project, run_engine, run_model, auth.uid()) returning id into created;
  return created;
end;
$$;

create function public.store_analysis_result(
  target_run uuid, final_engine text, final_model text, documents integer, result_notes jsonb, result_findings jsonb
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  run public.analysis_runs;
  first_seen jsonb;
  inserted integer;
begin
  select * into run from public.analysis_runs
  where id = target_run and status = 'running' and started_by = auth.uid()
    and company_id in (select private.my_company_ids())
  for update;
  if run.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if jsonb_array_length(result_findings) > 200 then raise exception 'too_many_findings' using errcode = 'P0001'; end if;

  -- Entschiedene Hinweise bleiben unangetastet. Nur offene werden durch das neue Ergebnis ersetzt.
  -- Hat die KI diesmal nicht mitgeprüft, bleiben auch ihre früheren Hinweise stehen (wie isReplacedBy in src/analysis/run.ts).
  -- Wird ein offener Hinweis wieder gefunden, behält er sein Datum. Sonst spränge er im Monatsbericht mit jeder Prüfung weiter.
  select coalesce(jsonb_object_agg(fingerprint, created_at), '{}'::jsonb) into first_seen
  from public.findings where project_id = run.project_id and status = 'open';
  delete from public.findings
  where project_id = run.project_id and status = 'open' and (final_engine = 'openai' or engine = 'rules');

  insert into public.findings (company_id, project_id, run_id, engine, category, title, what_found, why_notable, evidence,
    amount, amount_basis, direction, confidence, confidence_reason, fingerprint, created_at)
  select distinct on (f.fingerprint) run.company_id, run.project_id, run.id, f.engine, f.category, f.title, f.what_found,
    f.why_notable, f.evidence, f.amount, f.amount_basis, f.direction, f.confidence, f.confidence_reason, f.fingerprint,
    coalesce((first_seen ->> f.fingerprint)::timestamptz, now())
  from jsonb_to_recordset(result_findings) as f (
    engine text, category text, title text, what_found text, why_notable text, evidence jsonb, amount numeric,
    amount_basis text, direction text, confidence smallint, confidence_reason text, fingerprint text
  )
  where not exists (
    select 1 from public.findings known where known.project_id = run.project_id and known.fingerprint = f.fingerprint
  );
  get diagnostics inserted = row_count;

  update public.analysis_runs
  set status = 'finished', finished_at = now(), engine = final_engine, model = final_model,
      document_count = documents, finding_count = inserted, notes = result_notes
  where id = run.id;
  update public.projects set last_reviewed_at = now() where id = run.project_id;
  perform private.log_activity(run.company_id, run.project_id, 'analysis_finished', jsonb_build_object('findings', inserted));
  return inserted;
end;
$$;

create function public.fail_analysis_run(target_run uuid) returns void
language sql security definer set search_path = '' as $$
  update public.analysis_runs set status = 'failed', finished_at = now()
  where id = target_run and status = 'running' and started_by = auth.uid();
$$;

-- Konto löschen (Recht auf Löschung) -----------------------------------------
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  -- Unternehmen zuerst löschen oder verlassen, sonst blieben Daten ohne Zuständige zurück.
  if exists (select 1 from public.company_members where user_id = me) then
    raise exception 'still_member' using errcode = 'P0001';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke all on all functions in schema private from public;
grant execute on function private.my_company_ids(), private.has_role(uuid, text[]) to authenticated;

revoke all on function
  public.create_company(text), public.create_invitation(uuid, text, text), public.preview_invitation(text),
  public.accept_invitation(text), public.start_analysis_run(uuid, text, text),
  public.store_analysis_result(uuid, text, text, integer, jsonb, jsonb), public.fail_analysis_run(uuid),
  public.delete_my_account() from public, anon;
grant execute on function
  public.create_company(text), public.create_invitation(uuid, text, text), public.preview_invitation(text),
  public.accept_invitation(text), public.start_analysis_run(uuid, text, text),
  public.store_analysis_result(uuid, text, text, integer, jsonb, jsonb), public.fail_analysis_run(uuid),
  public.delete_my_account() to authenticated;
