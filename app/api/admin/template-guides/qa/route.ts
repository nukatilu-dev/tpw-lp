import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { isTemplateMasterDefinition } from "@/lib/templates/master"
import { collectLatestRequiredResults, createTemplateQACases, isTemplateQAApproved, templateFingerprint, type TemplateQARun } from "@/lib/templates/qa-catalog"
import { runTemplateMasterQASuite } from "@/lib/templates/qa-playwright"
import { getQATargetBlockReason } from "@/lib/templates/qa-target"
import type { CoreTemplateKey } from "@/lib/templates/registry"

export const runtime = "nodejs"
export const maxDuration = 180

const KEYS: CoreTemplateKey[] = [
  "business-profile",
  "digital-menu",
  "product-catalog",
  "creative-portfolio",
  "personal-cv",
]

async function getAdminClient() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return { error: NextResponse.json({ error: "Silakan login kembali." }, { status: 401 }) }
  const { data: isAdmin, error: adminError } = await supabase.rpc("is_admin")
  if (adminError || !isAdmin) return { error: NextResponse.json({ error: "Akses Admin tidak diizinkan." }, { status: 403 }) }
  return { supabase, user }
}

function recordContent(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

export async function POST(request: Request) {
  const auth = await getAdminClient()
  if ("error" in auth) return auth.error
  const guard = getQATargetBlockReason({
    stagingUrl: process.env.TPW_LP_QA_STAGING_URL,
    expectedSupabaseUrl: process.env.TPW_LP_QA_STAGING_SUPABASE_URL,
    activeSupabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    confirmation: process.env.TPW_LP_QA_STAGING_CONFIRMATION,
  })
  if (guard) return NextResponse.json({ status: "BLOCKED", error: guard }, { status: 412 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "JSON tidak valid." }, { status: 400 })
  }
  const key = typeof body.templateKey === "string" ? body.templateKey : ""
  if (!KEYS.includes(key as CoreTemplateKey)) return NextResponse.json({ error: "Template key tidak valid." }, { status: 400 })
  const templateKey = key as CoreTemplateKey
  const testId = typeof body.testId === "string" ? body.testId : undefined
  if (testId && !createTemplateQACases(templateKey).some((testCase) => testCase.id === testId)) return NextResponse.json({ error: "Test ID tidak cocok dengan template." }, { status: 400 })

  const { data: row, error: readError } = await auth.supabase
    .from("template_guides")
    .select("content,theme_key")
    .eq("template_key", templateKey)
    .maybeSingle()
  if (readError) return NextResponse.json({ error: readError.message }, { status: 400 })
  const content = recordContent(row?.content)
  const masterDefinition = content.masterDefinition
  if (!row || !isTemplateMasterDefinition(masterDefinition, templateKey)) {
    return NextResponse.json({ status: "BLOCKED", error: "Simpan Master ke staging sebelum menjalankan QA." }, { status: 409 })
  }

  const adminEmail = process.env.TPW_LP_QA_ADMIN_EMAIL
  const adminPassword = process.env.TPW_LP_QA_ADMIN_PASSWORD
  const ownerEmail = process.env.TPW_LP_QA_OWNER_EMAIL
  const ownerPassword = process.env.TPW_LP_QA_OWNER_PASSWORD
  if (!adminEmail || !adminPassword) return NextResponse.json({ status: "BLOCKED", error: "Akun Admin test staging belum dikonfigurasi." }, { status: 412 })

  const exampleContent = { ...content }
  delete exampleContent.masterDefinition
  delete exampleContent.qaRuns
  delete exampleContent.masterApproval
  const run = await runTemplateMasterQASuite({
    baseUrl: process.env.TPW_LP_QA_STAGING_URL!,
    adminEmail,
    adminPassword,
    ownerEmail: ownerEmail ?? "",
    ownerPassword: ownerPassword ?? "",
    templateKey,
    masterDefinition,
    exampleContent,
    onlyTestId: testId,
  })

  const qaRuns = Array.isArray(content.qaRuns) ? content.qaRuns as TemplateQARun[] : []
  const nextContent = {
    ...content,
    qaRuns: [...qaRuns, run],
    masterApproval: null,
  }
  const { error: writeError } = await auth.supabase
    .from("template_guides")
    .update({ content: nextContent, updated_at: new Date().toISOString(), updated_by: auth.user.id })
    .eq("template_key", templateKey)
  if (writeError) return NextResponse.json({ error: `QA selesai tetapi hasil gagal disimpan: ${writeError.message}`, run }, { status: 500 })
  return NextResponse.json({ run, approved: false })
}

export async function PUT(request: Request) {
  const auth = await getAdminClient()
  if ("error" in auth) return auth.error
  const guard = getQATargetBlockReason({
    stagingUrl: process.env.TPW_LP_QA_STAGING_URL,
    expectedSupabaseUrl: process.env.TPW_LP_QA_STAGING_SUPABASE_URL,
    activeSupabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    confirmation: process.env.TPW_LP_QA_STAGING_CONFIRMATION,
  })
  if (guard) return NextResponse.json({ status: "BLOCKED", error: guard }, { status: 412 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "JSON tidak valid." }, { status: 400 })
  }
  const key = typeof body.templateKey === "string" ? body.templateKey : ""
  if (!KEYS.includes(key as CoreTemplateKey)) return NextResponse.json({ error: "Template key tidak valid." }, { status: 400 })
  const templateKey = key as CoreTemplateKey

  const { data: row, error } = await auth.supabase.from("template_guides")
    .select("content")
    .eq("template_key", templateKey)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  const content = recordContent(row?.content)
  const master = content.masterDefinition
  if (!row || !isTemplateMasterDefinition(master, templateKey)) return NextResponse.json({ error: "Master belum tersimpan." }, { status: 409 })

  const runs = Array.isArray(content.qaRuns) ? content.qaRuns as TemplateQARun[] : []
  const exampleContent = { ...content }
  delete exampleContent.masterDefinition
  delete exampleContent.qaRuns
  delete exampleContent.masterApproval
  const masterVersion = templateFingerprint(master)
  const exampleVersion = templateFingerprint(exampleContent)
  const matchingRuns = runs.filter((run) => run.masterVersion === masterVersion && run.exampleVersion === exampleVersion)
  const requiredResults = collectLatestRequiredResults(createTemplateQACases(templateKey), matchingRuns, masterVersion, exampleVersion)
  const latest = matchingRuns.at(-1)
  if (!latest) return NextResponse.json({ error: "Jalankan QA untuk versi Master/contoh terbaru." }, { status: 409 })
  if (!isTemplateQAApproved(requiredResults)) return NextResponse.json({ error: "Approval ditolak: semua test wajib harus PASS pada Master dan contoh konten saat ini." }, { status: 409 })

  const approval = {
    masterVersion: latest.masterVersion,
    runId: latest.id,
    approvedAt: new Date().toISOString(),
    approvedBy: auth.user.id,
  }
  const { error: writeError } = await auth.supabase.from("template_guides")
    .update({ content: { ...content, masterApproval: approval }, updated_at: approval.approvedAt, updated_by: auth.user.id })
    .eq("template_key", templateKey)
  if (writeError) return NextResponse.json({ error: writeError.message }, { status: 400 })
  return NextResponse.json({ approval })
}
