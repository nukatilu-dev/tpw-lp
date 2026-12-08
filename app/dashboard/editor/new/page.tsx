import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import UniversalEditor from "@/components/templates/universal-editor"
import type { CoreTemplateKey, TemplateKey } from "@/lib/templates/registry"
import type { ThemeKey } from "@/lib/templates/themes"
import "../editor.css"

export const dynamic = "force-dynamic"

const GUIDE_KEYS: CoreTemplateKey[] = ["business-profile", "personal-cv", "digital-menu", "product-catalog", "creative-portfolio"]
const THEME_KEYS = ["dark", "light", "colorful", "botanical", "editorial", "coffeehouse", "showcase", "expedition"] as const
const DEFAULT_THEMES: Record<CoreTemplateKey, ThemeKey> = {
  "business-profile": "light",
  "personal-cv": "dark",
  "digital-menu": "dark",
  "product-catalog": "light",
  "creative-portfolio": "colorful",
}

export default async function NewWebsitePage({ searchParams }: {
  searchParams: Promise<{ template?: string; guide?: string; theme?: string }>
}) {
  const { template, guide, theme } = await searchParams
  const requestedGuide = guide || template
  if (requestedGuide && !GUIDE_KEYS.includes(requestedGuide as CoreTemplateKey)) redirect("/dashboard")
  if (theme && !THEME_KEYS.includes(theme as typeof THEME_KEYS[number])) redirect("/dashboard")
  const initialGuide = (requestedGuide as CoreTemplateKey) || "business-profile"
  const nextPath = `/dashboard/editor/new?template=${initialGuide}${theme ? `&theme=${encodeURIComponent(theme)}` : ""}`

  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) redirect(`/login?next=${encodeURIComponent(nextPath)}`)

  // Satu Universal Editor untuk semua jenis template (Master Spec A1/C1).
  const [membershipResult, entitlementResult, socialsResult, pendingCountResult, draftCountResult] = await Promise.all([
    supabase.rpc("get_my_membership"),
    supabase.rpc("get_my_lpf_entitlement"),
    supabase
      .from("social_accounts")
      .select("platform, url, locked")
      .eq("user_id", user.id)
      .eq("locked", true),
    supabase
      .from("landing_pages")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("status", "pending_review")
      .is("deleted_at", null),
    supabase
      .from("landing_pages")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .eq("status", "draft")
      .is("deleted_at", null),
  ])
  if (membershipResult.error) {
    console.error("New website membership:", membershipResult.error.message)
    throw new Error("Gagal memverifikasi membership akun.")
  }
  if (entitlementResult.error) {
    console.error("New website LPF entitlement:", entitlementResult.error.message)
    throw new Error("Gagal memverifikasi entitlement domain.")
  }
  if (socialsResult.error) {
    console.error("New website locked social accounts:", socialsResult.error.message)
    throw new Error("Gagal memuat akun sosial terkunci.")
  }
  if (pendingCountResult.error) {
    console.error("New website pending submission count:", pendingCountResult.error.message)
    throw new Error("Gagal memuat kuota pengajuan website.")
  }
  if (draftCountResult.error) {
    console.error("New website draft count:", draftCountResult.error.message)
    throw new Error("Gagal memuat kuota draft website.")
  }
  if ((draftCountResult.count ?? 0) >= 5) redirect("/dashboard?draftLimit=1")

  const membership = Array.isArray(membershipResult.data)
    ? membershipResult.data[0]
    : membershipResult.data
  const entitlement = Array.isArray(entitlementResult.data)
    ? entitlementResult.data[0]
    : entitlementResult.data
  const socialLocked = (membership?.membership_type as string) === "lpf"
  const domainType = entitlement?.can_use_lpf_domain === true ? "lpf" : "lp"
  const lockedSocials: Record<string, string> = {}
  for (const social of socialsResult.data || []) {
    lockedSocials[social.platform] = social.url
  }

  return <UniversalEditor
    userId={user.id}
    guide={initialGuide}
    theme={(theme as ThemeKey) || DEFAULT_THEMES[initialGuide]}
    domainType={domainType}
    socialLocked={socialLocked}
    lockedSocials={lockedSocials}
    pendingSubmissionCount={pendingCountResult.count ?? 0}
  />
}
