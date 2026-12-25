-- One opaque identifier per delivery, retained across retries even if sent_at was lost.
-- Keep the original family reference on deletion so membership checks fail closed.
alter table public.web_push_deliveries
  add column event_id uuid not null default gen_random_uuid() unique,
  add column family_id uuid;

create function public.resolve_web_push(p_event_id uuid)
returns table(kind text, family_id uuid)
language sql stable security definer set search_path = '' as $$
  select split_part(l.event_key,'/',1), l.family_id
  from public.web_push_deliveries l
  join public.web_push_devices d on d.id=l.device_id
  where l.event_id=p_event_id and d.user_id=auth.uid()
    and public.optional_mfa_satisfied()
    and (l.family_id is null or exists (
      select 1 from public.family_members m
      where m.family_id=l.family_id and m.user_id=d.user_id
        and (split_part(l.event_key,'/',1)<>'admission' or m.role='admin')
    ));
$$;
revoke all on function public.resolve_web_push(uuid) from public,anon;
grant execute on function public.resolve_web_push(uuid) to authenticated;

-- The return type now includes event_id. Keep existing event keys for deduplication.
drop function public.claim_web_push();
create function public.claim_web_push()
returns table(device_id uuid, event_key text, event_id uuid, kind text, endpoint text, keys jsonb)
language sql security invoker set search_path = '' as $$
  with subscribed as (
    select distinct user_id from public.web_push_devices
  ), snapshots as (
    select a.user_id,a.data,null::uuid as family_id from public.user_app_data a join subscribed using(user_id)
    union all
    select f.user_id,f.data,f.family_id from public.family_user_app_data f join subscribed using(user_id)
    join public.family_members m on m.family_id=f.family_id and m.user_id=f.user_id
  ), events(uid,kind,ref,started,family_id) as (
    select m.user_id,case when r.record_type='reimbursement' and m.user_id::text=r.data->>'fromId'
      then 'reimbursement_owed' else r.record_type end,r.family_id::text || '/' || r.record_id,r.created_at,r.family_id
    from public.family_shared_records r join public.family_members m using(family_id)
    where r.record_type in ('loan','loan_repayment','reimbursement')
      and r.data->>'status'='pending' and m.user_id <> r.created_by
      and m.user_id::text = case r.record_type
        when 'loan' then r.data->>'borrowerId'
        when 'loan_repayment' then r.data->>'lenderId'
        when 'reimbursement' then case
          when r.data->>'settlementMethod'='purchase' then null
          when r.data->>'fromId'=r.created_by::text then r.data->>'toId'
          when r.data->>'toId'=r.created_by::text then r.data->>'fromId' end end
    union all
    select m.user_id,case when m.user_id::text=c.original_data->>'fromId' then 'change_owed' else 'change' end,c.id::text,c.requested_at,c.family_id
    from public.family_reimbursement_change_requests c join public.family_members m using(family_id)
    where c.status='pending' and c.requested_by<>m.user_id
      and m.user_id::text in (c.original_data->>'fromId',c.original_data->>'toId')
    union all
    select recipient_id,'purchase',id,created_at,family_id from public.commissioned_purchases where status='pending'
    union all
    select payer_id,'reimbursement','purchase/' || id,reimbursement_issued_at,family_id
    from public.commissioned_purchases where status='confirmed' and reimbursement_status='pending'
    union all
    select u.id,'invitation',i.id::text,i.created_at,null
    from (
      select id,email,created_at from public.family_invitations
      where accepted_at is null and declined_at is null and requested_at is null and expires_at>now()
      union all
      select id,email,created_at from public.contact_invitations
      where accepted_at is null and declined_at is null and expires_at>now()
    ) i join public.profiles u on lower(u.email)=i.email
    union all
    select m.user_id,'admission',i.id::text,i.requested_at,i.family_id
    from public.family_invitations i join public.family_members m using(family_id)
    where m.role='admin' and i.requested_at is not null and i.reviewed_at is null
      and i.accepted_at is null and i.declined_at is null and i.expires_at>now()
    union all
    select s.user_id,'recurring',(v->>'id') || '/' || (v->>'nextDate'),now(),s.family_id
    from snapshots s cross join lateral jsonb_array_elements(
      case when jsonb_typeof(s.data->'recurringMovements')='array'
        then s.data->'recurringMovements' else '[]'::jsonb end) v
    where v->>'authorId'=s.user_id::text and v->>'status'='active' and v->>'id' is not null
      and v->>'nextDate' between to_char(now() at time zone 'Europe/Rome','YYYY-MM-DD')
        and to_char((now() at time zone 'Europe/Rome') + interval '3 days','YYYY-MM-DD')
      and extract(hour from now() at time zone 'Europe/Rome') between 9 and 20
  ), batch as (
    select distinct on (d.id, e.kind, md5(e.ref)) d.id, e.kind || '/' || md5(e.ref) as k, e.kind, e.family_id
    from events e join public.web_push_devices d on d.user_id=e.uid
    left join public.web_push_deliveries l on l.device_id=d.id and l.event_key=e.kind || '/' || md5(e.ref)
    where e.started>=d.created_at and e.started>now()-interval '7 days'
      and (l.device_id is null or (l.sent_at is null and l.attempts<5 and l.attempted_at<now()-interval '5 minutes'))
    order by d.id,e.kind,md5(e.ref),e.family_id limit 40
  ), claimed as (
    insert into public.web_push_deliveries as prev(device_id,event_key,family_id)
    select id,k,family_id from batch
    on conflict(device_id,event_key) do update set attempted_at=now(), attempts=prev.attempts+1, family_id=excluded.family_id
    where prev.sent_at is null and prev.attempts<5 and prev.attempted_at<now()-interval '5 minutes'
    returning prev.device_id,prev.event_key,prev.event_id
  )
  select c.device_id,c.event_key,c.event_id,b.kind,d.endpoint,d.keys
  from claimed c join batch b on b.id=c.device_id and b.k=c.event_key
  join public.web_push_devices d on d.id=c.device_id;
$$;
revoke all on function public.claim_web_push() from public,anon,authenticated;
grant execute on function public.claim_web_push() to service_role;
