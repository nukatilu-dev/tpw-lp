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
  if (!user.email_confirmed_at) return NextResponse.json({ error: "Email confirmation required" }, { status: 403 })

  const { data, error: activationError } = await supabase.rpc("tpw_lp_activate_my_trial")
  if (activationError) {
    // Unknown legacy accounts remain usable for dashboard and payments. Stage
    // B rollout failures are reported without disclosing database internals.
    console.error("Trial activation RPC failed", activationError.message)
    return NextResponse.json({ error: "Trial activation is unavailable" }, { status: 503 })
  }
  return NextResponse.json({ trial: Array.isArray(data) ? data[0] ?? null : data ?? null })
}
