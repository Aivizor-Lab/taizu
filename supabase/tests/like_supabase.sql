-- The parts of a Supabase project that the migrations use.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role supabase_auth_admin nologin noinherit createrole; create role owner_ login createrole; create role authenticator login noinherit;
grant anon, authenticated, service_role to authenticator; grant anon, authenticated, service_role, supabase_auth_admin to owner_;
create schema auth authorization supabase_auth_admin; grant usage on schema auth to anon, authenticated, service_role, owner_;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_anonymous boolean not null default false, created_at timestamptz default now());
alter table auth.users owner to supabase_auth_admin; grant all on auth.users to owner_;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage, create on schema public to owner_; alter schema public owner to owner_;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges for role owner_ in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role owner_ in schema public grant all on functions to anon, authenticated, service_role;
