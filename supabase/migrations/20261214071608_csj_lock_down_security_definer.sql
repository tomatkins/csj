-- Repo sync of a migration already applied live on Supabase project rkzfsvcwroqyvthjudha
-- as csj_lock_down_security_definer, version 20261214071608.
-- The function body of public.handle_new_user() is intentionally unchanged.

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
ALTER FUNCTION public.handle_new_user() SET search_path = '';
REVOKE SELECT ON public.profiles FROM anon;
