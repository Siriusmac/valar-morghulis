-- Si conserva soltanto l'identità familiare del conto, anche per membri
-- senza snapshot privato. Un ID mancante nello storico pregresso non prova
-- che il conto fosse familiare: anche i conti personali possono mancare.
create table public.archived_family_accounts (
  family_id uuid not null references public.families(id) on delete cascade,
  account_id uuid not null,
  primary key (family_id, account_id)
);

alter table public.archived_family_accounts enable row level security;
revoke all on public.archived_family_accounts from public, anon, authenticated;
grant select on public.archived_family_accounts to authenticated;
create policy "members read archived family account ids"
on public.archived_family_accounts for select to authenticated
using ((select public.optional_mfa_satisfied()) and public.is_family_member(family_id));

-- Stessa chiave di respond_to_family_reimbursement. Anche le scritture
-- tramite sync e le rettifiche partecipano alla serializzazione per famiglia.
create or replace function public.lock_family_balance_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_family_id uuid;
begin
  if tg_op = 'DELETE' then
    if old.record_type not in ('movement', 'transfer', 'reimbursement', 'loan_repayment') then return old; end if;
    target_family_id := old.family_id;
  else
    if new.record_type not in ('movement', 'transfer', 'reimbursement', 'loan_repayment') then return new; end if;
    target_family_id := new.family_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('family-reimbursement:' || target_family_id::text, 0));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.lock_family_balance_write() from public, anon, authenticated;

create trigger family_balance_write
before insert or update or delete on public.family_shared_records
for each row execute function public.lock_family_balance_write();

create or replace function public.delete_family_account(
  target_account_id uuid,
  movement_strategy text,
  replacement_account_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_family_id uuid;
  account_id_text text := target_account_id::text;
  replacement_id_text text := replacement_account_id::text;
begin
  select family_id into target_family_id
  from public.accounts
  where id = target_account_id and scope = 'family'
  for update;

  if target_family_id is null then raise exception 'family_account_not_found'; end if;
  if (select auth.uid()) is null or not public.is_family_admin(target_family_id) then
    raise exception 'family_admin_required';
  end if;
  if movement_strategy is null or movement_strategy not in ('keep', 'delete', 'reassign') then
    raise exception 'invalid_account_movement_strategy';
  end if;

  -- Come nel salvataggio dello snapshot, bloccare prima le copie private
  -- e poi il saldo, evitando di invertire l'ordine tra sync ed eliminazione.
  perform 1 from public.family_user_app_data
  where family_id = target_family_id
  for update;
  perform pg_advisory_xact_lock(hashtextextended('family-reimbursement:' || target_family_id::text, 0));

  if movement_strategy <> 'keep' and exists (
    select 1 from public.family_shared_records
    where family_id = target_family_id
      and public.jsonb_references_account(data, account_id_text)
      and (
        record_type in ('reimbursement', 'loan', 'loan_repayment')
        or (record_type in ('movement', 'scheduled_payment') and nullif(data ->> 'commissionedPurchaseId', '') is not null)
      )
  ) then
    raise exception 'account_has_reciprocal_operations';
  end if;

  if movement_strategy = 'reassign' then
    if replacement_account_id is null or replacement_account_id = target_account_id
      or not exists (
        select 1 from public.accounts
        where id = replacement_account_id and family_id = target_family_id and scope = 'family'
      ) then
      raise exception 'account_replacement_required';
    end if;
    if exists (
      select 1 from public.family_shared_records
      where family_id = target_family_id and record_type = 'transfer'
        and ((data ->> 'fromAccountId' = account_id_text and data ->> 'toAccountId' = replacement_id_text)
          or (data ->> 'toAccountId' = account_id_text and data ->> 'fromAccountId' = replacement_id_text))
    ) then
      raise exception 'account_replacement_creates_invalid_transfer';
    end if;
  end if;

  if movement_strategy = 'keep' then
    insert into public.archived_family_accounts (family_id, account_id)
    values (target_family_id, target_account_id)
    on conflict do nothing;
  elsif movement_strategy = 'delete' then
    delete from public.family_shared_records
    where family_id = target_family_id
      and record_type in ('movement', 'scheduled_payment', 'transfer')
      and public.jsonb_references_account(data, account_id_text);
  elsif movement_strategy = 'reassign' then
    update public.family_shared_records
    set data = public.jsonb_replace_account_reference(data, account_id_text, replacement_id_text), updated_at = now()
    where family_id = target_family_id
      and record_type in ('movement', 'scheduled_payment', 'transfer', 'reimbursement', 'loan', 'loan_repayment')
      and public.jsonb_references_account(data, account_id_text);
  end if;

  update public.family_user_app_data
  set data = public.jsonb_transform_account_snapshot(data, account_id_text, movement_strategy, replacement_id_text)
  where family_id = target_family_id;

  delete from public.accounts where id = target_account_id and family_id = target_family_id;
end;
$$;

create or replace function public.family_member_shared_balance(
  target_family_id uuid,
  target_user_id uuid
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  family_account_ids text[];
  member_ids jsonb;
  member_count integer;
  personal_share numeric;
  other_share numeric;
  result numeric := 0;
  item record;
  item_amount numeric;
  direction numeric;
  destination_is_family boolean;
  source_is_family boolean;
begin
  family_account_ids := array(
    select id::text from public.accounts
    where family_id = target_family_id and scope = 'family'
    union all
    select account_id::text from public.archived_family_accounts
    where family_id = target_family_id
  );

  for item in
    select record_type, data
    from public.family_shared_records
    where family_id = target_family_id
      and record_type in ('movement', 'reimbursement', 'transfer', 'loan_repayment')
  loop
    member_ids := item.data -> 'familyMemberIds';
    if jsonb_typeof(member_ids) is distinct from 'array'
      or jsonb_array_length(
        case when jsonb_typeof(member_ids) = 'array'
          then member_ids else '[]'::jsonb end
      ) = 0 then
      select coalesce(jsonb_agg(member.user_id::text), '[]'::jsonb)
      into member_ids
      from public.family_members member
      where member.family_id = target_family_id;
    end if;

    member_count := jsonb_array_length(member_ids);
    if member_count < 2 or not (member_ids ? target_user_id::text) then
      continue;
    end if;
    personal_share := 1.0 / member_count;
    other_share := (member_count - 1.0) / member_count;

    if item.record_type = 'movement' then
      if coalesce(item.data ->> 'accountId' = any(family_account_ids), false) then
        continue;
      end if;
      item_amount := coalesce(
        nullif(item.data ->> 'sharedSettlementAmount', '')::numeric,
        (item.data ->> 'amount')::numeric,
        0
      );
      direction := case when item.data ->> 'type' = 'income' then -1 else 1 end;
      result := result + case
        when item.data ->> 'memberId' = target_user_id::text
          then item_amount * other_share * direction
        else -item_amount * personal_share * direction
      end;
    elsif item.record_type = 'reimbursement'
      and coalesce(item.data ->> 'status', 'confirmed') = 'confirmed' then
      select coalesce(item.data ->> 'toAccountId' = any(family_account_ids), false) into destination_is_family;
      item_amount := coalesce((item.data ->> 'amount')::numeric, 0);
      if destination_is_family and nullif(item.data ->> 'workDescription', '') is null then
        result := result + case
          when item.data ->> 'fromId' = target_user_id::text
            then item_amount * other_share
          else -item_amount * personal_share
        end;
      else
        if item.data ->> 'toId' = target_user_id::text then
          result := result - item_amount;
        end if;
        if item.data ->> 'fromId' = target_user_id::text then
          result := result + item_amount;
        end if;
      end if;
    elsif item.record_type = 'transfer' then
      select coalesce(item.data ->> 'fromAccountId' = any(family_account_ids), false) into source_is_family;
      select coalesce(item.data ->> 'toAccountId' = any(family_account_ids), false) into destination_is_family;
      item_amount := coalesce((item.data ->> 'amount')::numeric, 0);
      if source_is_family and not destination_is_family then
        result := result + case
          when item.data ->> 'authorId' = target_user_id::text
            then -item_amount * other_share
          else item_amount * personal_share
        end;
      elsif not source_is_family and destination_is_family then
        result := result + case
          when item.data ->> 'authorId' = target_user_id::text
            then item_amount * other_share
          else -item_amount * personal_share
        end;
      end if;
    elsif item.record_type = 'loan_repayment'
      and item.data ->> 'status' = 'confirmed'
      and item.data ->> 'method' = 'family_credit' then
      item_amount := coalesce((item.data ->> 'amount')::numeric, 0);
      if item.data ->> 'borrowerId' = target_user_id::text then
        result := result - item_amount;
      end if;
      if item.data ->> 'lenderId' = target_user_id::text then
        result := result + item_amount;
      end if;
    end if;
  end loop;
  return round(result, 2);
end;
$$;

create or replace function public.respond_to_family_loan_repayment(
  target_family_id uuid,
  target_repayment_id text,
  accept_repayment boolean,
  selected_account_id text default null,
  selected_category_id text default null,
  target_recipient_movement_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  repayment_data jsonb;
  repayment_method text;
  account_is_owned boolean := false;
begin
  if current_user_id is null or not public.is_family_member(target_family_id) then
    raise exception 'family_membership_required';
  end if;
  -- Prima del FOR UPDATE, come nella conferma dei rimborsi. Le letture
  -- successive vedono anche le compensazioni appena confermate (READ COMMITTED).
  perform pg_advisory_xact_lock(hashtextextended('family-reimbursement:' || target_family_id::text, 0));
  select data into repayment_data from public.family_shared_records
  where family_id = target_family_id and record_type = 'loan_repayment' and record_id = target_repayment_id
  for update;
  if repayment_data is null then raise exception 'loan_repayment_not_found'; end if;
  if repayment_data ->> 'lenderId' <> current_user_id::text then raise exception 'loan_lender_required'; end if;
  if repayment_data ->> 'status' <> 'pending' then raise exception 'loan_repayment_already_resolved'; end if;
  repayment_method := repayment_data ->> 'method';

  if accept_repayment and repayment_method = 'family_credit' then
    if (repayment_data ->> 'amount')::numeric >
         public.family_member_shared_balance(target_family_id, (repayment_data ->> 'borrowerId')::uuid)
      or (repayment_data ->> 'amount')::numeric >
         -public.family_member_shared_balance(target_family_id, current_user_id) then
      raise exception 'insufficient_family_credit';
    end if;
  end if;

  if accept_repayment and repayment_method = 'money' then
    if nullif(selected_account_id, '') is null then raise exception 'loan_destination_account_required'; end if;
    select exists (
      select 1 from public.user_app_data app_data
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(app_data.data -> 'accounts') = 'array'
          then app_data.data -> 'accounts' else '[]'::jsonb end
      ) account
      where app_data.user_id = current_user_id
        and account ->> 'id' = selected_account_id
        and account ->> 'ownerId' = current_user_id::text
        and account ->> 'scope' = 'personal'
    ) into account_is_owned;
    if not account_is_owned then raise exception 'loan_account_not_owned'; end if;
    repayment_data := repayment_data || jsonb_build_object('toAccountId', selected_account_id);
  end if;
  if accept_repayment and repayment_method = 'purchase' then
    if nullif(selected_category_id, '') is null or nullif(target_recipient_movement_id, '') is null then
      raise exception 'loan_purchase_catalog_required';
    end if;
    repayment_data := repayment_data || jsonb_build_object(
      'categoryId', selected_category_id, 'recipientMovementId', target_recipient_movement_id
    );
  end if;

  repayment_data := repayment_data || case when accept_repayment then jsonb_build_object(
    'status', 'confirmed', 'confirmedBy', current_user_id::text, 'confirmedAt', now()
  ) else jsonb_build_object(
    'status', 'rejected', 'rejectedBy', current_user_id::text, 'rejectedAt', now()
  ) end;
  update public.family_shared_records set data = repayment_data, updated_at = now()
  where family_id = target_family_id and record_type = 'loan_repayment' and record_id = target_repayment_id;
end;
$$;
