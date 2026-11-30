import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import "../account.css"
import ReferralClient from "./referral-client"

export const dynamic = "force-dynamic"

export default async function ReferralPage() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) redirect("/login")

  const [overviewResult, commissionsResult, attributionsResult, payoutsResult, pagesResult, membershipResult] =
    await Promise.all([
      supabase.rpc("referral_overview"),
      supabase
        .from("referral_commissions")
        .select("id, order_id, commission_type, rate, base_amount, commission_amount, status, created_at, paid_at")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("referral_attributions")
        .select("referred_user_id, referral_code, created_at")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("payouts")
        .select("id, amount, method, destination, holder, status, note, created_at, processed_at")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("landing_pages")
        .select("id, title, slug, domain_type, status")
        .eq("owner_id", user.id)
        .is("deleted_at", null)
        .eq("status", "published"),
      supabase.rpc("get_my_membership"),
    ])

  const membership = Array.isArray(membershipResult.data)
    ? membershipResult.data[0]
    : membershipResult.data

  const overview = (overviewResult.data as Record<string, unknown>) || {}

  return (
    <ReferralClient
      membership={{
        type: (membership?.membership_type as string) || "lp",
        rate: Number(membership?.referral_rate ?? 0.2),
      }}
      overview={{
        code: (overview.referral_code as string) || "",
        referredCount: Number(overview.referred_count ?? 0),
        total: Number(overview.total_commission ?? 0),
        available: Number(overview.available_commission ?? 0),
        pending: Number(overview.pending_commission ?? 0),
        paid: Number(overview.paid_commission ?? 0),
      }}
      commissions={(commissionsResult.data || []) as {
        id: string
        order_id: string
        commission_type: string
        rate: number
        base_amount: number
        commission_amount: number
        status: string
        created_at: string
        paid_at: string | null
      }[]}
      attributions={(attributionsResult.data || []) as {
        referred_user_id: string
        referral_code: string
        created_at: string
      }[]}
      payouts={(payoutsResult.data || []) as {
        id: string
        amount: number
        method: string
        destination: string
        holder: string | null
        status: string
        note: string | null
        created_at: string
        processed_at: string | null
      }[]}
      pages={(pagesResult.data || []) as {
        id: string
        title: string
        slug: string | null
        domain_type: string
        status: string
      }[]}
    />
  )
}
