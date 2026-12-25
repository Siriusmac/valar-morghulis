-- Nessun backfill per deduzione. Solo il proprietario usa la tabella
-- temporanea di prove verificate descritta in docs/recupero-conti-familiari.md.
create schema if not exists skey_recovery;
revoke all on schema skey_recovery from public, anon, authenticated, service_role;

create or replace function skey_recovery.recover_account(
  target_family uuid, target_account uuid, apply_change boolean default false
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if target_family is null or target_account is null then return 'invalid'; end if;

  -- Una sola attribuzione, anche se più backup riportano la stessa riga.
  if not exists (
    select from pg_temp.verified_account_history
    where id = target_account and family_id = target_family and scope = 'family'
      and kept_history is true
  ) or exists (
    select from pg_temp.verified_account_history
    where id = target_account and (
      family_id is distinct from target_family or scope is distinct from 'family'
      or kept_history is not true
    )
  ) then return 'unverified'; end if;

  if apply_change then
    perform pg_advisory_xact_lock(hashtextextended('family-reimbursement:' || target_family::text, 0));
    -- Se ci sono scritture in corso, interrompere per evitare attese
    -- incrociate con la sincronizzazione familiare.
    lock table public.accounts, public.family_reimbursement_accounts,
      public.family_shared_records, public.archived_family_accounts
      in share row exclusive mode nowait;
  end if;

  if not exists (select from public.families where id = target_family)
    or exists (select from public.accounts where id = target_account)
    or exists (select from public.family_reimbursement_accounts where account_id = target_account::text)
    or exists (select from public.archived_family_accounts
               where account_id = target_account and family_id <> target_family)
    or exists (select from public.family_shared_records
               where family_id <> target_family and public.jsonb_references_account(data, target_account::text))
  then return 'conflict'; end if;

  if exists (select from public.archived_family_accounts
             where family_id = target_family and account_id = target_account)
  then return 'already_archived'; end if;

  -- Il riferimento conferma solo la presenza dello storico, mai la titolarità.
  if not exists (
    select from public.family_shared_records
    where family_id = target_family
      and record_type in ('movement', 'transfer', 'reimbursement', 'loan', 'loan_repayment', 'scheduled_payment')
      and public.jsonb_references_account(data, target_account::text)
  ) then return 'no_history'; end if;

  if apply_change is not true then return 'ready'; end if;
  insert into public.archived_family_accounts (family_id, account_id)
  values (target_family, target_account) on conflict do nothing;
  return case when found then 'restored' else 'already_archived' end;
end;
$$;

revoke all on function skey_recovery.recover_account(uuid, uuid, boolean)
  from public, anon, authenticated, service_role;
