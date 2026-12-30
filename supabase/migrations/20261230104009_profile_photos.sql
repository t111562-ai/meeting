-- A photo for each account. Only its owner and the site admins can see it.

alter table public.profiles add column photo text,
  add constraint profiles_own_photo check (photo ~ ('^' || id || '/[0-9a-f-]{36}\.jpg$'));
grant update (photo) on public.profiles to authenticated;

-- The site shrinks every photo to a small JPG before it is sent.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('avatars', 'avatars', false, 524288, array['image/jpeg']);

-- Photos are kept as account/photo.jpg. A few at a time are enough to replace one with another.
create function private.can_add_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select path ~ ('^' || (select auth.uid()) || '/[0-9a-f-]{36}\.jpg$')
    and exists (select 1 from public.profiles where id = (select auth.uid()))
    and (select count(*) from storage.objects o where o.bucket_id = 'avatars' and split_part(o.name, '/', 1) = (select auth.uid())::text) < 5;
$$;

create policy "See own photo or, as admin, any" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (split_part(name, '/', 1) = (select auth.uid())::text or (select private.is_admin())));
create policy "Add own photo" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and private.can_add_photo(name));
create policy "Remove own photo" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and split_part(name, '/', 1) = (select auth.uid())::text);

revoke execute on function private.can_add_photo(text) from public;
grant execute on function private.can_add_photo(text) to authenticated;
