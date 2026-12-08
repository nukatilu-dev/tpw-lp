import { cache } from "react"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { createClient } from "@/lib/supabase/server"
import { getLandingPageDomain } from "@/lib/domain"
import UniversalRenderer from "@/components/templates/universal-renderer"
import { toUniversalDocument } from "@/lib/templates/universal"
import type { TemplateKey } from "@/lib/templates/registry"

export const dynamic = "force-dynamic"
const UNIVERSAL_KEYS: TemplateKey[] = ["business-profile","personal-cv","digital-menu","gallery-photo","creative-portfolio","product-catalog"]

const getPublishedTenantPage = cache(async (hostname: string | null) => {
  const tenant = getLandingPageDomain(hostname)
  if (!tenant) return { tenant: null, page: null }
  const supabase = await createClient()
  const { data: page, error } = await supabase.from("published_landing_pages")
    .select("id,title,slug,domain_type,template_key,content")
    .eq("slug",tenant.slug).eq("domain_type",tenant.domainType).maybeSingle()
  if (error) {
    console.error("Failed to query published tenant page", {
      slug: tenant.slug,
      domainType: tenant.domainType,
      error: error.message,
    })
    throw new Error("Gagal memuat landing page publik.")
  }
  return { tenant, page }
})

export async function generateMetadata(): Promise<Metadata> {
  const headerStore = await headers()
  const { page } = await getPublishedTenantPage(headerStore.get("x-tpw-tenant-host"))
  return page ? { title: page.title } : {}
}

export default async function PublicTenantPage() {
  const headerStore = await headers()
  const { tenant, page } = await getPublishedTenantPage(headerStore.get("x-tpw-tenant-host"))
  if (!tenant || !page || !page.content || typeof page.content !== "object" || Array.isArray(page.content)) notFound()

  const content = page.content as Record<string, unknown>
  const templateKey = page.template_key as TemplateKey
  if (!UNIVERSAL_KEYS.includes(templateKey)) notFound()

  const document = toUniversalDocument(templateKey, content)
  return <UniversalRenderer document={document} />
}
