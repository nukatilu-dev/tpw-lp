\set ON_ERROR_STOP on
BEGIN;

-- Synthetic QA identities (not Owner identities and not production records).
INSERT INTO auth.users (id, aud, role, email, created_at, updated_at) VALUES
 ('a4000000-0000-4000-8000-000000000001','authenticated','authenticated','qa-referrer@invalid.example',now(),now()),
 ('a4000000-0000-4000-8000-000000000002','authenticated','authenticated','qa-referred@invalid.example',now(),now()),
 ('a4000000-0000-4000-8000-000000000003','authenticated','authenticated','qa-lpf@invalid.example',now(),now()),
 ('a4000000-0000-4000-8000-000000000004','authenticated','authenticated','qa-admin@invalid.example',now(),now());
INSERT INTO public.profiles (id,display_name) VALUES
 ('a4000000-0000-4000-8000-000000000001','QA Referrer'),
 ('a4000000-0000-4000-8000-000000000002','QA Referred'),
 ('a4000000-0000-4000-8000-000000000003','QA LPF'),
 ('a4000000-0000-4000-8000-000000000004','QA Admin');
INSERT INTO public.admin_users(user_id,role,is_active)
VALUES ('a4000000-0000-4000-8000-000000000004','admin',true);
INSERT INTO public.landing_pages(id,owner_id,title,template_key)
VALUES ('a4000000-0000-4000-8000-000000000010','a4000000-0000-4000-8000-000000000002','QA Page','business-profile');
INSERT INTO public.subscription_orders(id,user_id,landing_page_id,duration_months,amount,status)
VALUES ('a4000000-0000-4000-8000-000000000020','a4000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000010',1,5000,'paid');
INSERT INTO public.referral_commissions(id,order_id,referrer_user_id,referred_user_id,commission_type,rate,base_amount,commission_amount,status)
VALUES ('a4000000-0000-4000-8000-000000000030','a4000000-0000-4000-8000-000000000020','a4000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000002','first_purchase',0.20,5000,1000,'approved');

DO $test$
declare
  r jsonb;
  payout_a uuid;
  payout_b uuid;
  payout_c uuid;
  overview jsonb;
  n integer;
begin
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
  r := public.request_payout(600,'DANA','0812345678','QA Referrer','a4000000-0000-4000-8000-000000000101');
  payout_a := (r->>'payout_id')::uuid;
  if (r->>'status') <> 'requested' then raise exception 'payout request status mismatch'; end if;
  r := public.request_payout(600,'DANA','0812345678','QA Referrer','a4000000-0000-4000-8000-000000000101');
  if (r->>'payout_id')::uuid <> payout_a or r->>'idempotent' <> 'true' then raise exception 'payout idempotency failed'; end if;
  begin
    perform public.request_payout(401,'DANA','0812345678','QA Referrer','a4000000-0000-4000-8000-000000000102');
    raise exception 'overspend request unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'overspend request unexpectedly succeeded' then raise; end if;
    if sqlerrm not like 'Saldo komisi yang tersedia tidak mencukupi%' then raise; end if;
  end;
  select count(*) into n from public.payouts where user_id='a4000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'failed request left a payout row'; end if;
  overview := public.referral_overview();
  if (overview->>'available_commission')::integer <> 400 then raise exception 'reserved amount not deducted'; end if;

  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000004',true);
  r := public.admin_process_payout(payout_a,'paid','QA partial payment');
  if r->>'status' <> 'paid' then raise exception 'payout did not become paid'; end if;
  r := public.admin_process_payout(payout_a,'paid','duplicate request');
  if r->>'idempotent' <> 'true' then raise exception 'paid replay was not idempotent'; end if;
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
  overview := public.referral_overview();
  if (overview->>'available_commission')::integer <> 400 or (overview->>'paid_commission')::integer <> 600 then
    raise exception 'partial paid allocation balance mismatch: %', overview;
  end if;

  r := public.request_payout(400,'OVO','0812345679','QA Referrer','a4000000-0000-4000-8000-000000000103');
  payout_b := (r->>'payout_id')::uuid;
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000004',true);
  perform public.admin_process_payout(payout_b,'paid','QA final allocation');
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
  overview := public.referral_overview();
  if (overview->>'available_commission')::integer <> 0 or (overview->>'paid_commission')::integer <> 1000 then
    raise exception 'fully paid commission balance mismatch: %', overview;
  end if;

  INSERT INTO public.subscription_orders(id,user_id,landing_page_id,duration_months,amount,status)
  VALUES ('a4000000-0000-4000-8000-000000000021','a4000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000010',1,2500,'paid');
  INSERT INTO public.referral_commissions(id,order_id,referrer_user_id,referred_user_id,commission_type,rate,base_amount,commission_amount,status)
  VALUES ('a4000000-0000-4000-8000-000000000031','a4000000-0000-4000-8000-000000000021','a4000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000002','renewal',0.20,2500,500,'approved');
  r := public.request_payout(200,'GoPay','0812345680','QA Referrer','a4000000-0000-4000-8000-000000000104');
  payout_c := (r->>'payout_id')::uuid;
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000004',true);
  perform public.admin_process_payout(payout_c,'rejected','QA reject release');
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
  overview := public.referral_overview();
  if (overview->>'available_commission')::integer <> 500 then raise exception 'rejected payout did not release reservation'; end if;

  -- Legacy payout is held against available balance but is never linked to a commission.
  INSERT INTO public.payouts(user_id,amount,method,destination,status)
  VALUES ('a4000000-0000-4000-8000-000000000001',100,'dana','0812345678','requested');
  overview := public.referral_overview();
  if (overview->>'available_commission')::integer <> 400 then raise exception 'legacy active payout was not conservatively held'; end if;
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000004',true);
  begin
    perform public.admin_process_payout((select id from public.payouts where request_key is null and status='requested' order by created_at desc limit 1),'paid',null);
    raise exception 'unallocated legacy payout was paid';
  exception when raise_exception then
    if sqlerrm = 'unallocated legacy payout was paid' then raise; end if;
    if sqlerrm not like 'Pencairan historis belum memiliki bukti alokasi komisi%' then raise; end if;
  end;
  perform public.admin_process_payout((select id from public.payouts where request_key is null and status='requested' order by created_at desc limit 1),'rejected','QA release legacy hold');
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
  overview := public.referral_overview();
  if (overview->>'available_commission')::integer <> 500 then raise exception 'legacy rejection did not release hold'; end if;

  -- A failure while writing the audit trail rolls payout, allocation, and commission changes back.
  INSERT INTO public.subscription_orders(id,user_id,landing_page_id,duration_months,amount,status)
  VALUES ('a4000000-0000-4000-8000-000000000022','a4000000-0000-4000-8000-000000000002','a4000000-0000-4000-8000-000000000010',1,2500,'paid');
  INSERT INTO public.referral_commissions(id,order_id,referrer_user_id,referred_user_id,commission_type,rate,base_amount,commission_amount,status)
  VALUES ('a4000000-0000-4000-8000-000000000032','a4000000-0000-4000-8000-000000000022','a4000000-0000-4000-8000-000000000001','a4000000-0000-4000-8000-000000000002','renewal',0.20,2500,500,'approved');
  r := public.request_payout(500,'DANA','0812345678','QA Referrer','a4000000-0000-4000-8000-000000000105');
  payout_c := (r->>'payout_id')::uuid;
  create function public.qa_fail_payout_audit() returns trigger language plpgsql as $$begin if new.action='payout_paid' and new.actor_id='a4000000-0000-4000-8000-000000000004'::uuid then raise exception 'QA forced audit failure' using errcode='23514'; end if; return new; end$$;
  create trigger qa_fail_payout_audit before insert on public.admin_audit_logs for each row execute function public.qa_fail_payout_audit();
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000004',true);
  begin
    perform public.admin_process_payout(payout_c,'paid','force audit failure');
    raise exception 'expected audit failure did not happen';
  exception when check_violation then null;
  end;
  if (select status from public.payouts where id=payout_c) <> 'requested' then raise exception 'payout update escaped rollback'; end if;
  if (select status from public.payout_commission_allocations where payout_id=payout_c) <> 'reserved' then raise exception 'allocation update escaped rollback'; end if;
  drop trigger qa_fail_payout_audit on public.admin_audit_logs;
  drop function public.qa_fail_payout_audit();

  -- LPF valid input, duplicate pending, and strict URL/platform validation.
  perform set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000003',true);
  insert into public.social_accounts(user_id,platform,url,verified,locked)
  values ('a4000000-0000-4000-8000-000000000003','instagram','https://instagram.com/verified',true,true);
  r := public.submit_lpf_application(
    '[{"platform":"instagram","url":"https://instagram.com/qa-one","handle":"qa_one"},{"platform":"youtube","url":"https://youtube.com/@qa-two","handle":"qa_two"}]'::jsonb,
    'synthetic QA'
  );
  if r->>'status' <> 'pending' then raise exception 'LPF submit failed'; end if;
  if (select count(*) from public.social_accounts where user_id='a4000000-0000-4000-8000-000000000003' and locked) <> 1 then raise exception 'locked account was not preserved'; end if;
  begin
    perform public.submit_lpf_application('[{"platform":"instagram","url":"https://instagram.com/qa-three"},{"platform":"tiktok","url":"https://tiktok.com/@qa-four"}]'::jsonb,null);
    raise exception 'duplicate pending LPF application unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'duplicate pending LPF application unexpectedly succeeded' then raise; end if;
    if sqlerrm not like 'Masih ada pengajuan LPF%' then raise; end if;
  end;
  begin
    perform public.submit_lpf_application('[{"platform":"malware","url":"https://example.invalid/a"},{"platform":"tiktok","url":"https://tiktok.com/@qa-four"}]'::jsonb,null);
    raise exception 'unsupported platform unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'unsupported platform unexpectedly succeeded' then raise; end if;
    if sqlerrm not like 'Platform media sosial tidak didukung%' then raise; end if;
  end;
  begin
    perform public.submit_lpf_application('[{"platform":"instagram","url":"javascript:alert(1)"},{"platform":"tiktok","url":"https://tiktok.com/@qa-four"}]'::jsonb,null);
    raise exception 'invalid URL unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'invalid URL unexpectedly succeeded' then raise; end if;
    if sqlerrm not like 'URL akun media sosial tidak valid%' then raise; end if;
  end;
  begin
    perform public.submit_lpf_application('[{"platform":"instagram","url":"https://example.invalid/same"},{"platform":"tiktok","url":"https://example.invalid/same"}]'::jsonb,null);
    raise exception 'duplicate URL unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm = 'duplicate URL unexpectedly succeeded' then raise; end if;
    if sqlerrm not like 'URL akun media sosial tidak boleh duplikat%' then raise; end if;
  end;
  if (select count(*) from public.lpf_applications where user_id='a4000000-0000-4000-8000-000000000003' and status='pending') <> 1 then raise exception 'LPF single pending invariant failed'; end if;
end;
$test$;

ROLLBACK;
