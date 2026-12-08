import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), "utf8")

const [ownerMigration, marketingMigration, adminPage, adminClient, dashboardPage, dashboardClient, paymentsMigration, adminRoute, adminLandingPagesRoute, serverClient, trialStageA, trialStageB, trialRollback, trialFoundationRollback, activationRoute, confirmRoute, registerPage, tenantPage, accessMigration, storageMigration, activationHelper, newEditor, editEditor, universalEditor, accountTest, manifestTest, submitTest, workflowMigration, workflowTest, lifecycleMigration] = await Promise.all([
  read("supabase/migrations/20261205090000_tpw_lp_owner_trial_hardening.sql"),
  read("supabase/migrations/20261204170000_tpw_lp_marketing_status.sql"),
  read("app/admin/page.tsx"),
  read("app/admin/admin-client.tsx"),
  read("app/dashboard/page.tsx"),
  read("app/dashboard/dashboard-client.tsx"),
  read("supabase/migrations/20261129140000_tpw_lp_business_rpcs.sql"),
  read("app/api/admin/landing-pages/route.ts"),
  read("app/api/admin/landing-pages/route.ts"),
  read("lib/supabase/server.ts"),
  read("supabase/migrations/20261206100000_tpw_lp_trial_ledger_foundation.sql"),
  read("supabase/migrations/20261206110000_tpw_lp_trial_activation_enforcement.sql"),
  read("supabase/rollback/20261206110000_tpw_lp_trial_activation_enforcement.rollback.sql"),
  read("supabase/rollback/20261206100000_tpw_lp_trial_ledger_foundation.rollback.sql"),
  read("app/api/trial/activate/route.ts"),
  read("app/auth/confirm/route.ts"),
  read("app/register/page.tsx"),
  read("app/tenant-runtime/page.tsx"),
  read("supabase/migrations/20261130010000_landing_pages_access_control.sql"),
  read("supabase/migrations/20261201100000_website_assets_upload_access.sql"),
  read("lib/auth/redirect-url.ts"),
  read("app/dashboard/editor/new/page.tsx"),
  read("app/dashboard/editor/[id]/page.tsx"),
  read("components/templates/universal-editor.tsx"),
  read("supabase/tests/tpw_lp_account_trial.sql"),
  read("supabase/tests/tpw_lp_trial_manifest_integrity.sql"),
  read("supabase/tests/tpw_lp_trial_submit_integration.sql"),
  read("supabase/migrations/20261208012000_tpw_lp_dashboard_workflow.sql"),
  read("supabase/tests/tpw_lp_dashboard_workflow.sql"),
  read("supabase/migrations/20261208024000_tpw_lp_separate_lifecycle_quotas.sql"),
])

test("single permanent Owner is pinned to the approved UUID and cannot be changed by ordinary SQL", () => {
  assert.match(ownerMigration, /6d7c1a5c-429b-4109-a34d-44d9eb1296df/i)
  assert.match(ownerMigration, /CREATE TABLE IF NOT EXISTS public\.tpw_lp_owner_registry/)
  assert.match(ownerMigration, /BEFORE INSERT OR UPDATE OR DELETE OR TRUNCATE/)
  assert.match(ownerMigration, /TPW-LP Owner identity is immutable/)
  assert.match(ownerMigration, /CREATE OR REPLACE FUNCTION public\.tpw_lp_is_owner\(\)/)
})

test("Marketing mutation is Owner-only in RPC and profile trigger; UI visibility follows server Owner RPC", () => {
  assert.match(ownerMigration, /IF NOT public\.tpw_lp_is_owner\(\) THEN[\s\S]{0,80}Owner permission required/)
  assert.match(ownerMigration, /Only the Owner may change marketing_status/)
  assert.match(adminPage, /rpc\("tpw_lp_is_owner"\)/)
  assert.match(adminPage, /rpc\("is_admin"\)/)
  assert.match(adminClient, /disabled=\{!isOwner \|\| !marketingFeatureAvailable/)
  assert.match(marketingMigration, /m\.membership_type = 'lpf' AND m\.status = 'active'/)
  assert.match(marketingMigration, /p\.marketing_status = 'ON'/)
})

test("trial ledger remains inert and is not required by the client workflow", () => {
  assert.doesNotMatch(ownerMigration, /profiles_trial_window_guard|trial_started_at := now\(\)/)
  assert.doesNotMatch(dashboardPage, /tpw_lp_my_trial_status/)
  assert.doesNotMatch(dashboardClient, /billing-trial-reminder|Mulai Free Trial/)
  assert.match(adminPage, /rpc\("tpw_lp_admin_list_trial_status"\)/)
  assert.match(adminClient, /Pengingat trial:/)
  assert.match(trialStageB, /manifest_verified_at IS NULL/)
})

test("trial activation is confirmed-session validated, idempotent, and one grant per Auth UUID", () => {
  assert.match(activationRoute, /auth\.getUser\(\)/)
  assert.match(activationRoute, /email_confirmed_at/)
  assert.match(confirmRoute, /exchangeCodeForSession\(code\)/)
  assert.match(confirmRoute, /auth\.getUser\(\)/)
  assert.match(registerPage, /getAuthRedirectUrl\("\/auth\/confirm\?next=\/dashboard"\)/)
  assert.doesNotMatch(registerPage, /api\/trial\/activate/)
  assert.doesNotMatch(dashboardClient, /Mulai Free Trial|api\/trial\/activate/)
  assert.match(activationHelper, /tpw\.my\.id/)
  assert.match(confirmRoute, /rpc\("tpw_lp_activate_my_trial"\)/)
  assert.match(trialStageB, /ON CONFLICT\(user_id\) DO NOTHING/)
  assert.match(trialStageB, /interval '168 hours'/)
  assert.match(trialStageB, /expires_at>statement_timestamp\(\)/)
  assert.match(trialStageB, /email_confirmed_at/)
  assert.match(trialStageA, /user_id uuid PRIMARY KEY/)
  assert.match(trialStageA, /tpw_lp_trial_ledger_is_immutable/)
})

test("legacy unknown stays denied and Stage B requires explicit manifest and live-contract review", () => {
  assert.match(trialStageA, /SELECT u\.id, 'unknown', 'insufficient_history'/)
  assert.match(trialStageA, /v_decision = 'eligible'/)
  assert.match(trialStageA, /NOT p_evidence_verified/)
  for (const source of ["profile_trial_timestamps", "page_subscription_trials", "trial_orders_entitlements", "audit_security_grants"]) {
    assert.match(trialStageA, new RegExp(source))
    assert.match(manifestTest, new RegExp(source))
  }
  assert.match(trialStageA, /manifest_verified_at=NULL,manifest_verified_by=NULL,manifest_id=NULL/)
  assert.match(trialStageA, /manifest_auth_user_count=NULL/)
  assert.match(trialStageB, /count\(\*\) FROM auth\.users\) IS DISTINCT FROM v_rollout\.manifest_auth_user_count/)
  assert.match(trialStageA, /LOCK TABLE auth\.users IN SHARE MODE;[\s\S]*?FROM public\.tpw_lp_trial_rollout AS r WHERE r\.singleton FOR UPDATE;[\s\S]*?FROM auth\.users AS u WHERE u\.id = p_user_id FOR UPDATE/)
  assert.match(trialStageA, /CREATE TABLE public\.tpw_lp_trial_manifest_accounts/)
  const exactManifestCheck = trialStageB.slice(trialStageB.indexOf("SELECT id FROM auth.users"), trialStageB.indexOf("recognized page or Storage owner-policy set"))
  assert.match(exactManifestCheck, /SELECT id FROM auth\.users\s+EXCEPT\s+SELECT user_id FROM public\.tpw_lp_trial_manifest_accounts/)
  assert.match(exactManifestCheck, /SELECT user_id FROM public\.tpw_lp_trial_manifest_accounts[\s\S]*?EXCEPT\s+SELECT id FROM auth\.users/)
  assert.match(trialStageB, /manifest_id IS NULL/)
  assert.match(trialStageA, /'manifest_invalidated'/)
  assert.match(trialStageA, /v_decision <> 'unknown' AND v_history_sources_verified_at IS NULL/)
  assert.match(trialStageA, /history_sources_reference/)
  assert.match(manifestTest, /stale manifest verified/)
  assert.match(trialStageB, /manifest_verified_at IS NULL/)
  assert.match(trialStageB, /contract_verified_at IS NULL/)
  assert.match(trialStageB, /decision='eligible'/)
  assert.match(trialStageB, /tpw_lp_trial_landing_insert_guard/)
  assert.match(trialStageB, /tpw_lp_trial_landing_update_guard/)
  assert.match(trialStageB, /submit_contract_definition_hash/)
  assert.match(trialStageB, /submit_tests_passed IS DISTINCT FROM true/)
  assert.match(trialStageB, /backend_write_paths_verified IS DISTINCT FROM true/)
})

test("create, update, submit workflow, and exact-page subscription entitlement are server gated", () => {
  assert.doesNotMatch(newEditor, /tpw_lp_my_trial_status/)
  assert.match(newEditor, /get_my_lpf_entitlement/)
  assert.match(universalEditor, /create_landing_page_draft/)
  assert.doesNotMatch(editEditor, /tpw_lp_can_edit_landing_page/)
  assert.match(workflowMigration, /pg_advisory_xact_lock/)
  assert.match(lifecycleMigration, /v_draft_count >= 5/)
  assert.match(lifecycleMigration, /v_pending_count >= 3/)
  assert.match(lifecycleMigration, /rejected_permanently/)
  assert.match(lifecycleMigration, /repair_rejected_landing_page_content/)
  assert.match(workflowMigration, /GRANT EXECUTE ON FUNCTION public\.create_landing_page_draft/)
  assert.match(workflowTest, /Pending submissions consumed draft quota/)
  assert.match(workflowTest, /Rejected website did not retain its status/)
  assert.match(workflowTest, /Expected three pending submissions/)
  assert.match(workflowTest, /another user''s notifications/)
  assert.match(trialStageB, /s\.landing_page_id=lp\.id AND s\.user_id=auth\.uid\(\)/)
  assert.match(trialStageB, /lp\.id=p_page_id AND lp\.owner_id=auth\.uid\(\) AND lp\.deleted_at IS NULL/)
  assert.match(trialStageB, /NEW\.status='pending_review'/)
  assert.match(trialStageB, /FOR UPDATE TO authenticated USING/)
  assert.match(trialStageB, /tpw_lp_can_edit_storage_object\(name\)/)
  assert.match(trialStageB, /CREATE POLICY tpw_lp_entitled_landing_update/)
  assert.match(trialStageB, /owner_id=auth\.uid\(\) AND deleted_at IS NULL AND public\.tpw_lp_can_edit_landing_page\(id\)/)
  assert.match(trialStageB, /OLD\.status='pending_review' AND NEW\.status='draft'/)
  assert.match(trialStageB, /OLD\.status='published' AND NEW\.status='taken_down'/)
  assert.match(trialStageB, /avatar-\[0-9\]/)
  assert.match(trialStageB, /s\.landing_page_id=lp\.id AND s\.user_id=auth\.uid\(\)/)
  assert.match(trialStageB, /s\.status IN \('active','trial'\)/)
  assert.match(submitTest, /Submission during active trial/)
  assert.match(submitTest, /Submission under active page subscription failed/)
  assert.match(submitTest, /Expired trial without page subscription was allowed to submit/)
  assert.match(submitTest, /public\.admin_publish_landing_page/)
  assert.match(submitTest, /published_edit_test/)
  assert.match(submitTest, /withdraw_landing_page/)
  assert.match(submitTest, /tpw_lp_can_edit_storage_object/)
  assert.match(submitTest, /published_landing_pages WHERE id=f\.trial_page_id/)
  assert.match(submitTest, /Owner changed another account landing page/)
  assert.match(accountTest, /Known prior-trial account was granted another trial/)
  assert.match(accountTest, /Verified eligible legacy account did not receive its one 168-hour trial/)
  assert.match(accountTest, /Unconfirmed Auth account unexpectedly activated a trial/)
  assert.match(submitTest, /should_be_denied/)
  assert.match(trialRollback, /Stage A tables and all audit\/eligibility\/grant evidence are retained/)
  assert.match(trialFoundationRollback, /Stage B first/)
  assert.match(trialFoundationRollback, /Stage A rollback blocked: rollout or historical evidence has been recorded/)
  assert.match(trialFoundationRollback, /DROP TABLE public\.tpw_lp_account_trials/)
  assert.ok(trialRollback.indexOf("DROP FUNCTION IF EXISTS public.tpw_lp_can_edit_storage_object") < trialRollback.indexOf("DROP FUNCTION IF EXISTS public.tpw_lp_can_edit_landing_page"))
  assert.doesNotMatch(trialRollback, /landing_pages_create_own|landing_pages_update_own|tpw_lp_upload_own_images|UPDATE public\.tpw_lp_trial_rollout/i)
})

test("published pages remain public after trial expiry", () => {
  assert.match(accessMigration, /GRANT SELECT ON public\.published_landing_pages TO anon, authenticated/)
  assert.match(accessMigration, /landing_pages_public_published_read[\s\S]*?USING \(status = 'published' AND deleted_at IS NULL\)/)
  assert.match(tenantPage, /from\("published_landing_pages"\)/)
  assert.doesNotMatch(trialStageB, /CREATE POLICY tpw_lp_trial_landing_.*FOR SELECT/i)
})

test("production access migrations do not duplicate permissive owner or Admin policies", () => {
  assert.match(accessMigration, /'landing_pages_create_own'/)
  assert.match(accessMigration, /'landing_pages_update_own'/)
  assert.match(accessMigration, /'landing_pages_read'/)
  assert.doesNotMatch(accessMigration, /CREATE POLICY landing_pages_admin_update/)
  assert.match(storageMigration, /'tpw_lp_upload_own_images'/)
  assert.match(storageMigration, /'tpw_lp_update_own_images'/)
  assert.match(storageMigration, /'tpw_lp_delete_own_images'/)
  assert.doesNotMatch(storageMigration, /CREATE POLICY website_assets_admin_(insert|update|delete)/)
})

test("only editable owned page states expose the editor; rejected drafts remain resubmittable", () => {
  assert.match(editEditor, /!\["draft", "rejected", "taken_down"\]\.includes\(page\.status\)/)
  assert.match(dashboardClient, /\["draft", "rejected", "taken_down"\]\.includes\(page\.status\)/)
  assert.doesNotMatch(dashboardClient, /hasEditEntitlement/)
  assert.match(universalEditor, /canSubmitPage = !initialPage \|\| \["draft", "rejected", "taken_down"\]/)
})

test("existing Admin/payment paths use authenticated RPC context; no service-role entitlement bypass is added", () => {
  assert.match(adminRoute, /auth\.getUser\(\)/)
  assert.match(adminRoute, /rpc\("is_admin"\)/)
  assert.doesNotMatch(adminRoute, /service_role|SERVICE_ROLE_KEY/)
  assert.match(adminLandingPagesRoute, /auth\.getUser\(\)/)
  assert.match(adminLandingPagesRoute, /rpc\("is_admin"\)/)
  assert.doesNotMatch(adminLandingPagesRoute, /service_role|SERVICE_ROLE_KEY/)
  assert.match(serverClient, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/)
  assert.doesNotMatch(serverClient, /SERVICE_ROLE/)
  assert.match(trialStageB, /IF public\.is_admin\(\) THEN RETURN NEW; END IF/)
  assert.match(trialStageB, /IF v_uid IS NULL THEN RAISE EXCEPTION/)
  assert.doesNotMatch(trialStageB, /current_user\s*=\s*'service_role'|session_user\s*=\s*'service_role'/i)
  const confirmation = paymentsMigration.slice(paymentsMigration.indexOf("create or replace function public.admin_confirm_subscription_payment"))
  assert.doesNotMatch(confirmation, /UPDATE public\.landing_pages/i)
})

test("subscription payment can be confirmed manually by Admin; landing-page action does not invoke WAHA", () => {
  const confirmation = paymentsMigration.slice(paymentsMigration.indexOf("create or replace function public.admin_confirm_subscription_payment"))
  assert.match(confirmation, /IF NOT public\.is_admin\(\) THEN/)
  assert.match(confirmation, /status = 'paid'/i)
  assert.match(adminClient, /rpc\("admin_confirm_subscription_payment"/)
  assert.doesNotMatch(adminRoute, /WAHA_BASE_URL|WAHA_API_KEY|api\/sendText/)
  assert.match(adminRoute, /WAHA tidak digunakan pada v1\.0\.0/)
})
