import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import "../account.css"
import ProfileClient from "./profile-client"

export const dynamic = "force-dynamic"

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

export default async function ProfilePage() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) redirect("/login")

  const [profileResult, membershipResult] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "display_name, phone, address_line, city, avatar_url, whatsapp_phone, whatsapp_opt_in, wallet_type, wallet_number, wallet_holder, referral_code"
      )
      .eq("id", user.id)
      .maybeSingle(),
    supabase.rpc("get_my_membership"),
  ])

  const membership = Array.isArray(membershipResult.data)
    ? membershipResult.data[0]
    : membershipResult.data

  return (
    <ProfileClient
      userId={user.id}
      email={user.email || ""}
      profile={asRecord(profileResult.data)}
      membership={{
        type: (membership?.membership_type as string) || "lp",
        status: (membership?.status as string) || "active",
        rate: Number(membership?.referral_rate ?? 0.2),
      }}
    />
  )
}
