import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import AdminClient from "./admin-client"
import "./admin.css"

export const dynamic = "force-dynamic"

type LandingPage = {
  id: string
  owner_id: string
  title: string
  template_key: string
  slug: string | null
  domain_type: "lp" | "lpf"
  status: string
  review_note: string | null
  content: Record<string, unknown>
  created_at: string
  published_at: string | null
}

type AuditLog = {
  id: string
  actor_id: string | null
  landing_page_id: string | null
  action: string
  reason: string | null
  metadata: Record<string, unknown>
  created_at: string
}

type ProfileInfo = {
  display_name: string | null
  whatsapp_phone: string | null
  whatsapp_opt_in: boolean
}

type MemberRow = {
  user_id: string
  email: string
  display_name: string | null
  membership_type: string
  membership_status: string
  marketing_status: "ON" | "OFF"
  referral_rate: number
  referral_code: string | null
  whatsapp_phone: string | null
  whatsapp_opt_in: boolean
  social_count: number
  joined_at: string
}

type LpfApplicationRow = {
  application_id: string
  user_id: string
  email: string
  display_name: string | null
  status: string
  note: string | null
  decision_note: string | null
  created_at: string
  reviewed_at: string | null
  socials: { platform: string; url: string; handle: string | null; locked: boolean }[]
}

type ReferrerRow = {
  user_id: string
  email: string
  display_name: string | null
  referral_code: string | null
  referred_count: number
  total_commission: number
  pending_commission: number
  paid_commission: number
}

type PayoutRow = {
  id: string
  user_id: string
  email: string
  display_name: string | null
  amount: number
  method: string
  destination: string
  holder: string | null
  status: string
  note: string | null
  created_at: string
  processed_at: string | null
}

type SettingRow = {
  key: string
  value: Record<string, unknown>
  description: string | null
  updated_at: string
}

type PaymentQueueRow = {
  payment_id: string
  order_id: string
  user_id: string
  email: string
  display_name: string | null
  page_title: string | null
  amount: number
  duration_months: number
  plan_status: string | null
  order_status: string
  payment_status: string
  proof_path: string | null
  submitted_at: string
  reviewed_at: string | null
  rejection_note: string | null
}

export default async function AdminPage() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) redirect("/login")

  const { data: isAdmin, error: adminError } =
    await supabase.rpc("is_admin")

  if (adminError || !isAdmin) redirect("/dashboard")
  const { data: isOwner, error: ownerError } = await supabase.rpc("tpw_lp_is_owner")
  if (ownerError) throw new Error(`Gagal memeriksa identitas Owner: ${ownerError.message}`)

  const { data: pageRows, error: pageError } = await supabase
    .from("landing_pages")
    .select(
      "id, owner_id, title, template_key, slug, domain_type, status, review_note, content, created_at, published_at"
    )
    .order("created_at", { ascending: false })

  if (pageError) {
    throw new Error(`Gagal memuat landing pages: ${pageError.message}`)
  }

  const { data: logRows, error: logError } = await supabase
    .from("admin_audit_logs")
    .select("id, actor_id, landing_page_id, action, reason, metadata, created_at")
    .order("created_at", { ascending: false })
    .limit(200)

  if (logError) {
    throw new Error(`Gagal memuat audit log: ${logError.message}`)
  }

  const pages = (pageRows ?? []) as LandingPage[]
  const logs = (logRows ?? []) as AuditLog[]

  const [
    statsResult,
    membersResult,
    marketingResult,
    lpfResult,
    referrersResult,
    payoutsResult,
    settingsResult,
    paymentsResult,
    trialResult,
  ] = await Promise.all([
    supabase.rpc("admin_dashboard_stats"),
    supabase.rpc("admin_list_members"),
    supabase.rpc("admin_list_marketing_status"),
    supabase.rpc("admin_list_lpf_applications"),
    supabase.rpc("admin_list_referrers"),
    supabase.rpc("admin_list_payouts"),
    supabase
      .from("system_settings")
      .select("key, value, description, updated_at")
      .order("key", { ascending: true }),
    supabase.rpc("admin_list_payment_queue"),
    supabase.rpc("tpw_lp_admin_list_trial_status"),
  ])

  for (const [label, result] of [
    ["statistik", statsResult], ["anggota", membersResult], ["LPF", lpfResult],
    ["referral", referrersResult], ["payout", payoutsResult],
    ["pembayaran", paymentsResult], ["trial", trialResult],
  ] as const) {
    if (label === "trial" && result.error?.code === "PGRST202") {
      continue
    }
    if (result.error) throw new Error(`Gagal memuat data ${label}: ${result.error.message}`)
  }
  if (settingsResult.error) {
    throw new Error(`Gagal memuat pengaturan sistem: ${settingsResult.error.message}`)
  }

  const marketingFeatureAvailable = !marketingResult.error
  if (marketingResult.error && marketingResult.error.code !== "PGRST202") {
    throw new Error(`Gagal memuat status Marketing: ${marketingResult.error.message}`)
  }

  const marketingStatusByUser = new Map(
    ((marketingResult.data || []) as { user_id: string; marketing_status: string }[])
      .map((row) => [row.user_id, row.marketing_status === "ON" ? "ON" : "OFF"] as const)
  )
  const members = ((membersResult.data || []) as Omit<MemberRow, "marketing_status">[])
    .map((member) => ({
      ...member,
      marketing_status: marketingStatusByUser.get(member.user_id) || "OFF",
    })) as MemberRow[]

  const payments = (paymentsResult.data || []) as PaymentQueueRow[]

  // Signed URLs so Admin can inspect uploaded payment proofs (M7).
  const proofUrls: Record<string, string> = {}
  await Promise.all(
    payments
      .filter((payment) => payment.proof_path)
      .slice(0, 60)
      .map(async (payment) => {
        const { data } = await supabase.storage
          .from("payment-proofs")
          .createSignedUrl(payment.proof_path as string, 3600)
        if (data?.signedUrl) proofUrls[payment.payment_id] = data.signedUrl
      })
  )

  const userIds = [
    ...new Set([
      ...pages.map((page) => page.owner_id),
      ...logs.map((log) => log.actor_id).filter((id): id is string => Boolean(id)),
    ]),
  ]

  const profiles: Record<string, ProfileInfo> = {}

  if (userIds.length > 0) {
    const { data: profileRows, error: profileError } = await supabase
      .from("profiles")
      .select("id, display_name, whatsapp_phone, whatsapp_opt_in")
      .in("id", userIds)

    if (profileError) {
      throw new Error(`Gagal memuat profil pelanggan: ${profileError.message}`)
    }

    for (const profile of profileRows ?? []) {
      profiles[profile.id] = {
        display_name: profile.display_name,
        whatsapp_phone: profile.whatsapp_phone,
        whatsapp_opt_in: profile.whatsapp_opt_in,
      }
    }
  }

  return (
    <AdminClient
      adminName={
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "Owner"
      }
      adminEmail={user.email || ""}
      isOwner={Boolean(isOwner)}
      trialStatuses={(trialResult.data || []) as {
        user_id: string
        trial_started_at: string
        trial_expires_at: string
        trial_active: boolean
        days_remaining: number
      }[]}
      pages={pages}
      logs={logs}
      profiles={profiles}
      stats={(statsResult.data as Record<string, number>) || {}}
      members={members}
      marketingFeatureAvailable={marketingFeatureAvailable}
      lpfApplications={(lpfResult.data || []) as LpfApplicationRow[]}
      referrers={(referrersResult.data || []) as ReferrerRow[]}
      payouts={(payoutsResult.data || []) as PayoutRow[]}
      settings={(settingsResult.data || []) as SettingRow[]}
      payments={payments}
      proofUrls={proofUrls}
    />
  )
}
