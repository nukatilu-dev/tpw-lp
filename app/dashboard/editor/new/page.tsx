import { randomUUID } from "crypto"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import UniversalEditor from "@/components/templates/universal-editor"
import type { TemplateKey } from "@/lib/templates/registry"
import type { ThemeKey } from "@/lib/templates/themes"
import "../editor.css"

export const dynamic = "force-dynamic"

const GUIDE_KEYS: TemplateKey[] = ["business-profile", "personal-cv", "digital-menu", "product-catalog", "creative-portfolio"]
const THEME_KEYS = ["dark", "light", "colorful", "botanical", "editorial", "coffeehouse", "showcase", "expedition"] as const

export default async function NewWebsitePage({ searchParams }: {
  searchParams: Promise<{ template?: string; guide?: string; theme?: string }>
}) {
  const { template, guide, theme } = await searchParams
  if (guide && !GUIDE_KEYS.includes(guide as TemplateKey)) redirect("/dashboard")
  if (theme && !THEME_KEYS.includes(theme as typeof THEME_KEYS[number])) redirect("/dashboard")

  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) redirect("/login")

  const { count, error: countError } = await supabase.from("landing_pages")
    .select("id", { count: "exact", head: true }).eq("owner_id", user.id)
    .is("deleted_at", null).in("status", ["draft", "pending_review", "rejected"])
  if (countError) throw new Error("Gagal memeriksa batas maksimal draft.")
  if ((count ?? 0) >= 3) redirect("/dashboard?limit=drafts")

  // Satu Universal Editor untuk semua jenis template (Master Spec A1/C1).
  const initialGuide = (guide as TemplateKey) || (template as TemplateKey) || "business-profile"
  const defaultThemes: Record<TemplateKey, ThemeKey> = {
    "business-profile": "light",
    "personal-cv": "dark",
    "digital-menu": "dark",
    "product-catalog": "light",
    "creative-portfolio": "colorful",
  }

  const [membershipResult, socialsResult] = await Promise.all([
    supabase.rpc("get_my_membership"),
    supabase
      .from("social_accounts")
      .select("platform, url, locked")
      .eq("user_id", user.id)
      .eq("locked", true),
  ])

  const membership = Array.isArray(membershipResult.data)
    ? membershipResult.data[0]
    : membershipResult.data
  const socialLocked = (membership?.membership_type as string) === "lpf"
  const lockedSocials: Record<string, string> = {}
  for (const social of socialsResult.data || []) {
    lockedSocials[social.platform] = social.url
  }

  const id = randomUUID()
  return <UniversalEditor
    userId={user.id}
    guide={initialGuide}
    theme={(theme as ThemeKey) || defaultThemes[initialGuide]}
    newPageId={id}
    newPageSlug={id}
    socialLocked={socialLocked}
    lockedSocials={lockedSocials}
  />
}
