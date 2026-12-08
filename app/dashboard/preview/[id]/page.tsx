import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import UniversalRenderer from "@/components/templates/universal-renderer"
import { createClient } from "@/lib/supabase/server"
import { getTemplateKey } from "@/lib/templates/registry"
import { toUniversalDocument } from "@/lib/templates/universal"

export const dynamic = "force-dynamic"

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

export default async function LandingPagePreview({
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
    .select("id, title, template_key, content")
    .eq("id", id)
    .eq("owner_id", user.id)
    .is("deleted_at", null)
    .maybeSingle()

  if (error) {
    console.error("Dashboard landing page preview:", error.message)
    throw new Error("Gagal memuat preview website.")
  }
  if (!page) notFound()

  const templateKey = getTemplateKey(page.template_key)
  if (!templateKey) notFound()

  return (
    <main>
      <header style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 24px", background: "#151513", color: "#f4eee8" }}>
        <Link href="/dashboard" className="page-open page-edit-link">
          Kembali ke Dashboard
        </Link>
        <strong>Preview: {page.title}</strong>
        <span style={{ marginLeft: "auto", fontSize: 13, color: "#aaa49b" }}>
          Preview privat · belum mengubah website publik
        </span>
      </header>
      <UniversalRenderer
        document={toUniversalDocument(templateKey, asRecord(page.content))}
      />
    </main>
  )
}
