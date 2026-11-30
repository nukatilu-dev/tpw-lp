import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import "../account.css"
import MembershipClient from "./membership-client"

export const dynamic = "force-dynamic"

export default async function MembershipPage() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) redirect("/login")

  const [membershipResult, socialsResult, applicationsResult, settingsResult] = await Promise.all([
    supabase.rpc("get_my_membership"),
    supabase
      .from("social_accounts")
      .select("id, platform, url, handle, verified, locked")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("lpf_applications")
      .select("id, status, note, decision_note, created_at, reviewed_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("system_settings")
      .select("value")
      .eq("key", "lpf_requirements")
      .maybeSingle(),
  ])

  const membership = Array.isArray(membershipResult.data)
    ? membershipResult.data[0]
    : membershipResult.data

  const requirements = (settingsResult.data?.value as Record<string, unknown>) || {}

  return (
    <MembershipClient
      membership={{
        type: (membership?.membership_type as string) || "lp",
        status: (membership?.status as string) || "active",
        rate: Number(membership?.referral_rate ?? 0.2),
      }}
      requirements={{
        minSocials: Number(requirements.min_social_accounts ?? 2),
        minFollowers: Number(requirements.min_followers ?? 0),
      }}
      socials={(socialsResult.data || []) as {
        id: string
        platform: string
        url: string
        handle: string | null
        verified: boolean
        locked: boolean
      }[]}
      applications={(applicationsResult.data || []) as {
        id: string
        status: string
        note: string | null
        decision_note: string | null
        created_at: string
        reviewed_at: string | null
      }[]}
    />
  )
}
