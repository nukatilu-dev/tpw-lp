import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import "../editor.css"
import UniversalEditor from "@/components/templates/universal-editor"
import type { TemplateKey } from "@/lib/templates/registry"
import type { ThemeKey } from "@/lib/templates/themes"

export const dynamic = "force-dynamic"

const UNIVERSAL_KEYS: TemplateKey[] = [
  "business-profile",
  "personal-cv",
  "digital-menu",
  "product-catalog",
  "creative-portfolio",
  "gallery-photo",
]

const DEFAULT_THEMES: Record<TemplateKey, ThemeKey> = {
  "business-profile": "light",
  "personal-cv": "dark",
  "digital-menu": "dark",
  "product-catalog": "light",
  "creative-portfolio": "colorful",
  "gallery-photo": "light",
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

export default async function EditLandingPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) redirect("/login")

  const { data: page, error } = await supabase
    .from("landing_pages")
    .select("id,title,slug,status,domain_type,template_key,content,rejection_editable_paths")
    .eq("id", id)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .single()

  if (error || !page) redirect("/dashboard")

  if (!["draft", "rejected", "taken_down"].includes(page.status)) {
    redirect("/dashboard")
  }

  const templateKey = page.template_key as TemplateKey
  if (!UNIVERSAL_KEYS.includes(templateKey)) redirect("/dashboard")

  const content = asRecord(page.content)
  const meta = asRecord(content._tpw)
  const theme = (typeof meta.themeKey === "string" && meta.themeKey
    ? meta.themeKey
    : DEFAULT_THEMES[templateKey]) as ThemeKey

  const [membershipResult, entitlementResult, socialsResult, pendingCountResult] = await Promise.all([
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
  ])
  if (membershipResult.error) {
    console.error("Edit website membership:", membershipResult.error.message)
    throw new Error("Gagal memverifikasi membership akun.")
  }
  if (entitlementResult.error) {
    console.error("Edit website LPF entitlement:", entitlementResult.error.message)
    throw new Error("Gagal memverifikasi entitlement domain.")
  }
  if (socialsResult.error) {
    console.error("Edit website locked social accounts:", socialsResult.error.message)
    throw new Error("Gagal memuat akun sosial terkunci.")
  }
  if (pendingCountResult.error) {
    console.error("Edit website pending submission count:", pendingCountResult.error.message)
    throw new Error("Gagal memuat kuota pengajuan website.")
  }

  const membership = Array.isArray(membershipResult.data)
    ? membershipResult.data[0]
    : membershipResult.data
  const entitlement = Array.isArray(entitlementResult.data)
    ? entitlementResult.data[0]
    : entitlementResult.data
  if (page.domain_type === "lpf" && entitlement?.can_use_lpf_domain !== true) redirect("/dashboard")
  const socialLocked = (membership?.membership_type as string) === "lpf"
  const lockedSocials: Record<string, string> = {}
  for (const social of socialsResult.data || []) {
    lockedSocials[social.platform] = social.url
  }

  // Semua website lama dan baru masuk ke satu Universal WYSIWYG Editor.
  // Konten lama tetap dipertahankan; UniversalEditor dan mapper menangani
  // konversi tampilan berdasarkan template_key.
  return (
    <UniversalEditor
      userId={user.id}
      guide={templateKey}
      theme={theme}
      domainType={page.domain_type}
      socialLocked={socialLocked}
      lockedSocials={lockedSocials}
      initialPage={{
        id: page.id,
        title: page.title,
        slug: page.slug,
        status: page.status,
        domain_type: page.domain_type,
        content,
        rejection_editable_paths: page.rejection_editable_paths ?? [],
      }}
      pendingSubmissionCount={pendingCountResult.count ?? 0}
    />
  )
}
