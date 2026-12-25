-- Solo PostgreSQL locale vuoto, con psql -X -v ON_ERROR_STOP=1 -f scripts/test-family-balance.sql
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

do $$
declare
  family uuid := gen_random_uuid();
  borrower uuid := gen_random_uuid();
  lender uuid := gen_random_uuid();
  joint uuid := gen_random_uuid();
  third_member uuid := gen_random_uuid();
  payment numeric;
begin
  insert into public.families values (family);
  insert into public.family_members values (family, borrower), (family, lender);
  insert into public.accounts values (joint, family, 'family');
  perform set_config('test.user_id', borrower::text, true);
  insert into public.family_shared_records (family_id, record_type, record_id, created_by, data) values
    (family, 'movement', 'expense', borrower, jsonb_build_object('amount', 72, 'memberId', borrower, 'accountId', joint)),
    (family, 'transfer', 'deposit', borrower, jsonb_build_object('amount', 40, 'authorId', borrower, 'fromAccountId', 'cash', 'toAccountId', joint)),
    (family, 'transfer', 'withdrawal', borrower, jsonb_build_object('amount', 20, 'authorId', borrower, 'fromAccountId', joint, 'toAccountId', 'cash')),
    (family, 'reimbursement', 'refund', borrower, jsonb_build_object('amount', 100, 'fromId', borrower, 'toId', lender, 'toAccountId', joint)),
    (family, 'loan', 'loan', lender, jsonb_build_object('amount', 100, 'borrowerId', borrower, 'lenderId', lender, 'status', 'confirmed'));
  assert public.family_member_shared_balance(family, borrower) = 60;
  perform public.delete_family_account(joint, 'keep');
  assert not exists (select from public.accounts where id = joint);
  assert public.family_member_shared_balance(family, borrower) = 60;
  assert public.family_member_shared_balance(family, lender) = -60;
  delete from public.family_shared_records where record_type = 'transfer';
  assert public.family_member_shared_balance(family, borrower) = 50;
  perform public.create_family_loan_repayment(family, 'a', 'loan', 50, current_date, '', 'family_credit');
  perform set_config('test.user_id', lender::text, true);
  foreach payment in array array[50, 30, 0] loop
    -- Ultima prova: solo il debito del prestatore scende, credito invariato.
    if payment = 0 then
      update public.family_shared_records
      set data = data || jsonb_build_object('familyMemberIds', jsonb_build_array(borrower, lender));
      insert into public.family_members values (family, third_member);
    end if;
    insert into public.family_shared_records (family_id, record_type, record_id, created_by, data) values
      (family, 'reimbursement', 'other', lender, jsonb_build_object('amount', greatest(payment, 30),
       'fromId', lender, 'toId', case when payment = 0 then third_member else borrower end));
    assert public.family_member_shared_balance(family, borrower) = 50 - payment;
    begin
      perform public.respond_to_family_loan_repayment(family, 'a', true);
      raise exception 'compensazione non disponibile accettata';
    exception when raise_exception then
      if sqlerrm <> 'insufficient_family_credit' then raise; end if;
    end;
    assert (select data ->> 'status' from public.family_shared_records where record_id = 'a') = 'pending';
    assert (select data ->> 'amount' from public.family_shared_records where record_id = 'loan') = '100';
    delete from public.family_shared_records where record_id = 'other';
  end loop;
  -- Due richieste già pendenti sullo stesso credito: solo la prima può consumarlo.
  insert into public.family_shared_records (family_id, record_type, record_id, created_by, data)
    select family, 'loan_repayment', 'b', borrower, data || '{"id":"b"}'::jsonb
    from public.family_shared_records where record_id = 'a';
  perform public.respond_to_family_loan_repayment(family, 'a', true);
  assert public.family_member_shared_balance(family, borrower) = 0;
  begin
    perform public.respond_to_family_loan_repayment(family, 'b', true);
    raise exception 'credito utilizzato due volte';
  exception when raise_exception then
    if sqlerrm <> 'insufficient_family_credit' then raise; end if;
  end;
  perform public.respond_to_family_loan_repayment(family, 'b', false);
  assert (select data ->> 'status' from public.family_shared_records where record_id = 'b') = 'rejected';
end;
$$;
rollback;
