-- Repo sync of a migration already applied live on Supabase project rkzfsvcwroqyvthjudha.
-- pg_graphql is unused by the app (the site reads profiles via REST only)
-- and was dropped to clear Supabase lint 0027 (pg_graphql_authenticated_table_exposed).

drop extension if exists pg_graphql;
