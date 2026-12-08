const RESERVED_TPW_SUBDOMAINS = new Set([
  "app",
  "api",
  "n8n",
  "portainer",
  "portal",
  "waha",
  "www",
])

export function getLandingPageHostname(
  slug: string | null | undefined,
  domainType: string | null | undefined
): string | null {
  if (!slug) return null

  const suffix = domainType === "lpf" ? "-lpf" : ""
  return `${slug}${suffix}.tpw.my.id`
}

export function getLandingPageDomain(
  hostname: string | null | undefined
): { slug: string; domainType: "lp" | "lpf" } | null {
  if (!hostname) return null

  const host = hostname.toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "")
  const subdomain = host.match(/^([a-z0-9]+(?:-[a-z0-9]+)*)\.tpw\.my\.id$/)?.[1]

  if (!subdomain || RESERVED_TPW_SUBDOMAINS.has(subdomain)) return null

  const lpfMatch = subdomain.match(/^([a-z0-9]+(?:-[a-z0-9]+)*)-lpf$/)
  if (lpfMatch) {
    return { slug: lpfMatch[1], domainType: "lpf" }
  }

  const legacyLpMatch = subdomain.match(/^([a-z0-9]+(?:-[a-z0-9]+)*)-lp$/)
  if (legacyLpMatch) {
    return { slug: legacyLpMatch[1], domainType: "lp" }
  }

  return {
    slug: subdomain,
    domainType: "lp",
  }
}
