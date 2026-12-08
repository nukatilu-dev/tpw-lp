import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

function internalPath(value: string | null) {
  return value?.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && !/[\u0000-\u001f]/.test(value)
    ? value
    : "/dashboard"
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url)
  const next = internalPath(url.searchParams.get("next"))
  const code = url.searchParams.get("code")
  const supabase = await createClient()

  if (!code) return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin))
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
  if (exchangeError) return NextResponse.redirect(new URL("/login?error=auth_callback", url.origin))

  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user || !user.email_confirmed_at) {
    return NextResponse.redirect(new URL("/login?error=email_confirmation_required", url.origin))
  }

  const { error: activationError } = await supabase.rpc("tpw_lp_activate_my_trial")
  if (activationError) console.error("Trial activation after confirmation failed", activationError.message)
  return NextResponse.redirect(new URL(next, url.origin))
}
