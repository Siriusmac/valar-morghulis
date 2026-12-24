-- Il lavoro compensa esclusivamente il saldo tra i due membri.
-- workDescription distingue il lavoro senza introdurre un nuovo valore
-- di settlementMethod nelle app che usano una enum chiusa.
create or replace function public.validate_family_work_reimbursement()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  work_amount numeric;
begin
  if new.record_type <> 'reimbursement' then return new; end if;
  if tg_op = 'UPDATE' then
    if old.data ? 'workDescription' then
      -- Uno snapshot precedente alla conferma non può ripristinare lo stato in attesa.
      if old.data ->> 'status' <> 'pending' and new.data ->> 'status' = 'pending' then
        return old;
      end if;
      if (new.data - array['status', 'confirmedBy', 'confirmedAt', 'rejectedBy', 'rejectedAt',
        'cancelledBy', 'cancelledAt', 'familyMemberIds']) is distinct from
        (old.data - array['status', 'confirmedBy', 'confirmedAt', 'rejectedBy', 'rejectedAt',
        'cancelledBy', 'cancelledAt', 'familyMemberIds']) then
        raise exception 'invalid_work_reimbursement_change';
      end if;
    elsif new.data ? 'workDescription' then
      raise exception 'invalid_work_reimbursement_change';
    end if;
  end if;
  if not (new.data ? 'workDescription') then return new; end if;

  work_amount := (new.data ->> 'amount')::numeric;
  if new.data ->> 'fromId' is distinct from new.created_by::text
    or new.data ->> 'authorId' is distinct from new.created_by::text
    or new.data ->> 'toId' is null
    or new.data ->> 'toId' = new.created_by::text
    or new.data ->> 'settlementMethod' is not null
    or new.data ->> 'fromAccountId' is not null
    or new.data ->> 'toAccountId' is not null
    or new.data ->> 'commissionedPurchaseId' is not null
    or char_length(btrim(coalesce(new.data ->> 'workDescription', ''))) not between 1 and 250
    or work_amount is null
    or work_amount in ('NaN'::numeric, 'Infinity'::numeric, '-Infinity'::numeric)
    or work_amount <= 0 or work_amount <> round(work_amount, 2) then
    raise exception 'invalid_work_reimbursement';
  end if;
  return new;
end;
$$;

create trigger validate_family_work_reimbursement_trigger
before insert or update on public.family_shared_records
for each row execute function public.validate_family_work_reimbursement();

revoke all on function public.validate_family_work_reimbursement() from public;

create or replace function public.respond_to_family_reimbursement(
  target_family_id uuid,
  target_reimbursement_id text,
  accept_reimbursement boolean,
  selected_account_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  reimbursement_data jsonb;
  reimbursement_author uuid;
  reimbursement_from uuid;
  reimbursement_to uuid;
  is_work boolean;
  work_amount numeric;
begin
  if current_user_id is null or not public.is_family_member(target_family_id) then
    raise exception 'family_membership_required';
  end if;

  -- Serializza le conferme dei rimborsi della stessa famiglia prima di leggere il saldo.
  perform pg_advisory_xact_lock(hashtextextended('family-reimbursement:' || target_family_id::text, 0));

  select data, created_by
  into reimbursement_data, reimbursement_author
  from public.family_shared_records
  where family_id = target_family_id
    and record_type = 'reimbursement'
    and record_id = target_reimbursement_id
  for update;

  if reimbursement_data is null then
    raise exception 'reimbursement_not_found';
  end if;
  reimbursement_from := nullif(reimbursement_data ->> 'fromId', '')::uuid;
  reimbursement_to := nullif(reimbursement_data ->> 'toId', '')::uuid;
  if current_user_id = reimbursement_author
    or (current_user_id is distinct from reimbursement_from
      and current_user_id is distinct from reimbursement_to) then
    raise exception 'reimbursement_counterparty_required';
  end if;
  if coalesce(reimbursement_data ->> 'status', 'confirmed') <> 'pending' then
    raise exception 'reimbursement_already_resolved';
  end if;

  is_work := reimbursement_data ? 'workDescription';
  if is_work then
    if reimbursement_author is distinct from reimbursement_from
      or current_user_id is distinct from reimbursement_to then
      raise exception 'reimbursement_counterparty_required';
    end if;
    if accept_reimbursement then
      work_amount := (reimbursement_data ->> 'amount')::numeric;
      if work_amount > -public.family_member_shared_balance(target_family_id, reimbursement_from)
        or work_amount > public.family_member_shared_balance(target_family_id, reimbursement_to) then
        raise exception 'work_reimbursement_exceeds_balance';
      end if;
    end if;
  elsif nullif(selected_account_id, '') is not null then
    if current_user_id = reimbursement_from then
      reimbursement_data := jsonb_set(reimbursement_data, '{fromAccountId}', to_jsonb(selected_account_id), true);
    else
      reimbursement_data := jsonb_set(reimbursement_data, '{toAccountId}', to_jsonb(selected_account_id), true);
    end if;
  end if;

  if accept_reimbursement then
    if not is_work and (nullif(reimbursement_data ->> 'fromAccountId', '') is null
      or nullif(reimbursement_data ->> 'toAccountId', '') is null) then
      raise exception 'reimbursement_accounts_required';
    end if;
    reimbursement_data := reimbursement_data
      - array['rejectedBy', 'rejectedAt']
      || jsonb_build_object(
        'status', 'confirmed',
        'confirmedBy', current_user_id::text,
        'confirmedAt', now()
      );
  else
    reimbursement_data := reimbursement_data
      - array['confirmedBy', 'confirmedAt']
      || jsonb_build_object(
        'status', 'rejected',
        'rejectedBy', current_user_id::text,
        'rejectedAt', now()
      );
  end if;

  update public.family_shared_records
  set data = reimbursement_data, updated_at = now()
  where family_id = target_family_id
    and record_type = 'reimbursement'
    and record_id = target_reimbursement_id;
end;
$$;

revoke all on function public.respond_to_family_reimbursement(uuid, text, boolean, text) from public;
grant execute on function public.respond_to_family_reimbursement(uuid, text, boolean, text) to authenticated;
