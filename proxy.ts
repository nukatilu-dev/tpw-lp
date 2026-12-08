import { NextResponse, type NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"
import { getLandingPageDomain } from "@/lib/domain"

export async function proxy(request: NextRequest) {
  const routedTenantHost = request.headers.get("x-tpw-tenant-host")
  if (
    request.nextUrl.pathname === "/tenant-runtime" &&
    routedTenantHost &&
    getLandingPageDomain(routedTenantHost)
  ) {
    return NextResponse.next()
  }

  const hostname = request.headers.get("host") ?? request.nextUrl.hostname
  const tenant = getLandingPageDomain(hostname)

  if (tenant) {
    if (request.nextUrl.pathname !== "/") {
      return NextResponse.json(
        { error: "Not Found" },
        { status: 404 }
      )
    }

    const requestHeaders = new Headers(request.headers)
    requestHeaders.set("x-tpw-tenant-host", hostname)

    return NextResponse.rewrite(new URL("/tenant-runtime", request.url), {
      request: { headers: requestHeaders },
    })
  }

  if (request.nextUrl.pathname === "/tenant-runtime") {
    return NextResponse.json({ error: "Not Found" }, { status: 404 })
  }

  return await updateSession(request)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
