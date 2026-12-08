import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import TemplatePreviewGallery from "@/components/templates/template-preview-gallery"
import type { CoreTemplateKey } from "@/lib/templates/registry"

export const dynamic = "force-dynamic"

const TEMPLATE_KEYS: CoreTemplateKey[] = [
  "business-profile",
  "digital-menu",
  "product-catalog",
  "creative-portfolio",
  "personal-cv",
]

export default async function TemplatePreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>
}) {
  const { template } = await searchParams
  const initialTemplate = TEMPLATE_KEYS.includes(template as CoreTemplateKey)
    ? template as CoreTemplateKey
    : "business-profile"
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) redirect("/login")

  return <TemplatePreviewGallery initialTemplate={initialTemplate} />
}
