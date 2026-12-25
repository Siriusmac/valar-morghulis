-- Solo PostgreSQL vuoto e isolato. Eseguire con ON_ERROR_STOP e assert attivi.
begin;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as
  $$ select current_setting('test.user_id')::uuid $$;
create function public.optional_mfa_satisfied() returns boolean language sql as $$ select true $$;
create function public.is_family_member(uuid) returns boolean language sql as $$ select true $$;
create function public.is_family_admin(uuid) returns boolean language sql as $$ select true $$;
create table public.families (id uuid primary key);
create table public.family_members (family_id uuid, user_id uuid);
create table public.accounts (id uuid primary key, family_id uuid, scope text);
create table public.family_user_app_data (family_id uuid, data jsonb);
create table public.family_shared_records (
  family_id uuid, record_type text, record_id text, created_by uuid, data jsonb, updated_at timestamptz,
  primary key (family_id, record_type, record_id)
);
\ir ../supabase/migrations/20260901100000_family_loans.sql
\ir ../supabase/migrations/20260909010000_account_deletion_strategies.sql
\ir ../supabase/migrations/20261225210000_family_balance_history_and_credit.sql
create role service_role;
create table public.family_reimbursement_accounts (family_id uuid, account_id text);
create temp table verified_account_history (
  family_id uuid, id uuid, scope text, kept_history boolean
) on commit drop;

do $$
declare
  f uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  payer uuid := gen_random_uuid();
begin
  insert into public.families values (f), (other);
  insert into public.family_members values (f, payer), (f, gen_random_uuid());
  insert into public.family_user_app_data values
    (f, jsonb_build_object('accounts', jsonb_build_array(jsonb_build_object('id', a, 'scope', 'family'))));
  insert into public.family_shared_records (family_id, record_type, record_id, created_by, data)
    values (f, 'movement', 'expense', payer, jsonb_build_object('amount', 72, 'memberId', payer, 'accountId', a));
end;
$$;
\ir ../supabase/migrations/20261225212000_recover_archived_family_accounts.sql
\ir ../supabase/migrations/20261225212000_recover_archived_family_accounts.sql

do $$
declare
  f uuid := (select family_id from public.family_shared_records);
  other uuid := (select id from public.families where id <> f);
  a uuid := (select (data ->> 'accountId')::uuid from public.family_shared_records);
  payer uuid := (select created_by from public.family_shared_records);
  missing_family uuid := gen_random_uuid();
  client text;
begin
  foreach client in array array['anon','authenticated','service_role'] loop
    assert not has_schema_privilege(client, 'skey_recovery', 'usage');
    assert not has_function_privilege(client, 'skey_recovery.recover_account(uuid,uuid,boolean)', 'execute');
  end loop;
  assert not exists (select from public.archived_family_accounts);
  assert skey_recovery.recover_account(null,a,true) = 'invalid';
  assert skey_recovery.recover_account(f,null,true) = 'invalid';
  insert into verified_account_history values (missing_family,a,'family',true);
  assert skey_recovery.recover_account(missing_family,a,true) = 'conflict';
  delete from verified_account_history where family_id = missing_family;
  assert skey_recovery.recover_account(f,a,true) = 'unverified';
  insert into verified_account_history values (f,a,'personal',true);
  assert skey_recovery.recover_account(f,a,true) = 'unverified';
  update verified_account_history set scope = 'family', kept_history = false;
  assert skey_recovery.recover_account(f,a,true) = 'unverified';
  update verified_account_history set kept_history = true;
  assert skey_recovery.recover_account(other,a,true) = 'unverified';
  insert into verified_account_history values (other,a,'family',true);
  assert skey_recovery.recover_account(f,a,true) = 'unverified';
  delete from verified_account_history where family_id = other;
  insert into public.accounts values (a,other,'family');
  assert skey_recovery.recover_account(f,a,true) = 'conflict';
  delete from public.accounts;
  insert into public.family_reimbursement_accounts values (f,a::text);
  assert skey_recovery.recover_account(f,a,true) = 'conflict';
  delete from public.family_reimbursement_accounts;
  insert into public.archived_family_accounts values (other,a);
  assert skey_recovery.recover_account(f,a,true) = 'conflict';
  delete from public.archived_family_accounts;
  update public.family_shared_records set family_id = other;
  assert skey_recovery.recover_account(f,a,true) = 'conflict';
  update public.family_shared_records set family_id = f, data = data - 'accountId';
  assert skey_recovery.recover_account(f,a,true) = 'no_history';
  update public.family_shared_records set data = data || jsonb_build_object('accountId', a);
  insert into verified_account_history select * from verified_account_history;
  assert skey_recovery.recover_account(f,a) = 'ready';
  assert not exists (select from public.archived_family_accounts);
  assert public.family_member_shared_balance(f,payer) = 36;
  assert skey_recovery.recover_account(f,a,true) = 'restored';
  assert skey_recovery.recover_account(f,a,true) = 'already_archived';
  assert (select count(*) from public.archived_family_accounts) = 1;
  assert public.family_member_shared_balance(f,payer) = 0;
end;
$$;
rollback;
