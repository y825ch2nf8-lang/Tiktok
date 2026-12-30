-- Privater Speicher für Originaldateien. Größe und Dateitypen prüft der Server zusätzlich zum Browser.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents', 'documents', false, 20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'message/rfc822',
    'text/plain'
  ]
)
on conflict (id) do update
set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Pfad: Unternehmen/Projekt/Dokument/Dateiname. Text wird verglichen statt umgewandelt,
-- damit ein absichtlich kaputter Pfad keinen Fehler auslöst, sondern einfach nichts findet.
create function private.can_access_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id::text = split_part(path, '/', 2)
      and p.company_id::text = split_part(path, '/', 1)
      and p.company_id in (select private.my_company_ids())
  );
$$;

create function private.can_delete_file(path text, uploader text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.projects p
    where p.id::text = split_part(path, '/', 2)
      and p.company_id::text = split_part(path, '/', 1)
      and p.company_id in (select private.my_company_ids())
      and (
        uploader = (select auth.uid())::text
        or p.created_by = (select auth.uid())
        or private.has_role(p.company_id, array['owner', 'admin'])
      )
  );
$$;
revoke all on function private.can_access_file(text), private.can_delete_file(text, text) from public;
grant execute on function private.can_access_file(text), private.can_delete_file(text, text) to authenticated;

create policy "RechnungRadar: Dateien lesen" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and private.can_access_file(name));
create policy "RechnungRadar: Dateien hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and array_length(storage.foldername(name), 1) = 3 and private.can_access_file(name));
create policy "RechnungRadar: Dateien löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and private.can_delete_file(name, owner_id));
