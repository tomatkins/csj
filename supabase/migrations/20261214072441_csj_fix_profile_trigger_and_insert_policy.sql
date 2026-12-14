-- Repo sync of a migration already applied live on Supabase project rkzfsvcwroqyvthjudha
-- as csj_fix_profile_trigger_and_insert_policy, version 20261214072441.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
begin
  insert into public.profiles (id, email, first_name, last_name, username, x_handle, facebook_url, youtube_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'first_name', ''),
    coalesce(new.raw_user_meta_data->>'last_name', ''),
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'x_handle',
    new.raw_user_meta_data->>'facebook_url',
    new.raw_user_meta_data->>'youtube_url'
  );
  return new;
exception when others then
  raise warning 'handle_new_user: profile insert failed for user %: % (%)', new.id, sqlerrm, sqlstate;
  return new;
end
$function$;

ALTER FUNCTION public.handle_new_user() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

INSERT INTO public.profiles (id, email, first_name, last_name, username, x_handle, facebook_url, youtube_url)
SELECT
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data->>'first_name', ''),
  coalesce(u.raw_user_meta_data->>'last_name', ''),
  coalesce(u.raw_user_meta_data->>'username', split_part(u.email, '@', 1)),
  u.raw_user_meta_data->>'x_handle',
  u.raw_user_meta_data->>'facebook_url',
  u.raw_user_meta_data->>'youtube_url'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

DROP POLICY "Service can insert profiles" ON public.profiles;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.profiles FROM anon;
