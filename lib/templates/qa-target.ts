export type QATargetConfig = {
  stagingUrl?: string
  expectedSupabaseUrl?: string
  activeSupabaseUrl?: string
  confirmation?: string
}

export function getQATargetBlockReason(config: QATargetConfig): string | null {
  if (!config.stagingUrl || !config.expectedSupabaseUrl || config.confirmation !== "I_CONFIRM_STAGING") {
    return "QA BLOCKED: konfigurasi staging belum lengkap. Tidak ada test atau penulisan database dilakukan."
  }

  let app: URL
  let expectedSupabase: URL
  let activeSupabase: URL
  try {
    app = new URL(config.stagingUrl)
    expectedSupabase = new URL(config.expectedSupabaseUrl)
    activeSupabase = new URL(config.activeSupabaseUrl ?? "")
  } catch {
    return "QA BLOCKED: URL staging tidak valid."
  }

  if (app.port === "3210" || app.port === "3000") return "QA BLOCKED: port production/Portal tidak boleh digunakan untuk QA."
  if ((app.hostname === "localhost" || app.hostname === "127.0.0.1") && app.port !== "3002") return "QA BLOCKED: development QA lokal wajib memakai port 3002."
  if (/\.tpw\.my\.id$/i.test(app.hostname) || app.hostname === "tpw.my.id") return "QA BLOCKED: host production TPW tidak dapat dipakai sebagai target QA."
  if (expectedSupabase.origin !== activeSupabase.origin) return "QA BLOCKED: Supabase aktif tidak cocok dengan allowlist staging."
  return null
}
