import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin")
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 })
  }
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  const { data: isAdmin } = await supabase.rpc("is_admin")
  if (isAdmin !== true) return NextResponse.json({ error: "Admin permission required" }, { status: 403 })

  let body: Record<string, unknown>
  try { body = await request.json() as Record<string, unknown> }
  catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }) }

  let result: unknown
  let errorMessage: string | undefined
  if (body.action === "review") {
    if (typeof body.userId !== "string" || typeof body.decision !== "string" ||
        typeof body.basis !== "string" || typeof body.reason !== "string" ||
        !Array.isArray(body.evidenceRefs) || body.evidenceRefs.some((v) => typeof v !== "string") ||
        !body.sourceReview || typeof body.sourceReview !== "object" || Array.isArray(body.sourceReview)) {
      return NextResponse.json({ error: "Invalid review data" }, { status: 400 })
    }
    const response = await supabase.rpc("tpw_lp_admin_record_legacy_eligibility", {
      p_user_id: body.userId,
      p_decision: body.decision,
      p_basis: body.basis,
      p_reason: body.reason,
      p_evidence_refs: body.evidenceRefs,
      p_evidence_verified: body.evidenceVerified === true,
      p_source_review: body.sourceReview,
    })
    errorMessage = response.error?.message
  } else if (body.action === "verify_manifest" && typeof body.reason === "string") {
    const response = await supabase.rpc("tpw_lp_admin_verify_trial_manifest", { p_reason: body.reason })
    result = response.data
    errorMessage = response.error?.message
  } else if (body.action === "attest_contract" && typeof body.reference === "string" &&
      typeof body.reason === "string" && typeof body.backendPathsVerified === "boolean") {
    const response = await supabase.rpc("tpw_lp_admin_attest_trial_contract", {
      p_reference: body.reference,
      p_reason: body.reason,
      p_backend_paths_verified: body.backendPathsVerified,
    })
    errorMessage = response.error?.message
  } else if (body.action === "attest_history" && typeof body.reference === "string" &&
      typeof body.reason === "string" && typeof body.sourcesComplete === "boolean") {
    const response = await supabase.rpc("tpw_lp_admin_attest_history_sources", {
      p_reference: body.reference,
      p_reason: body.reason,
      p_sources_complete: body.sourcesComplete,
    })
    errorMessage = response.error?.message
  } else if (body.action === "attest_submit" && typeof body.contractReference === "string" &&
      typeof body.testReference === "string" && typeof body.expectedStatus === "string" &&
      typeof body.testsPassed === "boolean" && typeof body.reason === "string") {
    const response = await supabase.rpc("tpw_lp_admin_attest_submit_contract", {
      p_contract_reference: body.contractReference,
      p_test_reference: body.testReference,
      p_tests_passed: body.testsPassed,
      p_expected_status: body.expectedStatus,
      p_reason: body.reason,
    })
    errorMessage = response.error?.message
  } else {
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 })
  }
  if (errorMessage) {
    console.error("Trial Admin operation failed", errorMessage)
    return NextResponse.json({ error: "Trial Admin operation failed" }, { status: 400 })
  }
  return NextResponse.json({ ok: true, result: result ?? null })
}
