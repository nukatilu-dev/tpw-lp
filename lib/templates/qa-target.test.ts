import assert from "node:assert/strict"
import test from "node:test"
import { getQATargetBlockReason } from "./qa-target"

const staging = {
  stagingUrl: "http://localhost:3002",
  expectedSupabaseUrl: "https://staging-project.supabase.co",
  activeSupabaseUrl: "https://staging-project.supabase.co",
  confirmation: "I_CONFIRM_STAGING",
}

test("allows explicitly confirmed local QA on port 3002 with matching staging Supabase", () => {
  assert.equal(getQATargetBlockReason(staging), null)
})

test("blocks QA without explicit staging confirmation or allowlist", () => {
  assert.match(String(getQATargetBlockReason({ ...staging, confirmation: undefined })), /konfigurasi staging belum lengkap/)
  assert.match(String(getQATargetBlockReason({ ...staging, expectedSupabaseUrl: undefined })), /konfigurasi staging belum lengkap/)
})

test("blocks protected ports and production TPW hosts", () => {
  assert.match(String(getQATargetBlockReason({ ...staging, stagingUrl: "http://localhost:3000" })), /port production\/Portal/)
  assert.match(String(getQATargetBlockReason({ ...staging, stagingUrl: "http://localhost:3210" })), /port production\/Portal/)
  assert.match(String(getQATargetBlockReason({ ...staging, stagingUrl: "https://tpw.my.id" })), /host production TPW/)
  assert.match(String(getQATargetBlockReason({ ...staging, stagingUrl: "https://app.tpw.my.id" })), /host production TPW/)
})

test("blocks mismatched active Supabase URL and non-3002 local ports", () => {
  assert.match(String(getQATargetBlockReason({ ...staging, activeSupabaseUrl: "https://production.supabase.co" })), /allowlist staging/)
  assert.match(String(getQATargetBlockReason({ ...staging, stagingUrl: "http://127.0.0.1:3003" })), /wajib memakai port 3002/)
})
