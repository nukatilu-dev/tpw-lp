import assert from "node:assert/strict"
import test from "node:test"
import { getLandingPageDomain, getLandingPageHostname } from "./domain.ts"

test("regular tenant hostnames use the slug subdomain", () => {
  assert.deepEqual(getLandingPageDomain("tahuhejo.tpw.my.id"), {
    slug: "tahuhejo",
    domainType: "lp",
  })
  assert.deepEqual(getLandingPageDomain("multi-part-tenant.tpw.my.id:3210"), {
    slug: "multi-part-tenant",
    domainType: "lp",
  })
  assert.equal(getLandingPageHostname("tahuhejo", "lp"), "tahuhejo.tpw.my.id")
})

test("LPF and legacy regular tenant hostnames remain supported", () => {
  assert.deepEqual(getLandingPageDomain("creator-lpf.tpw.my.id"), {
    slug: "creator",
    domainType: "lpf",
  })
  assert.deepEqual(getLandingPageDomain("legacy-lp.tpw.my.id"), {
    slug: "legacy",
    domainType: "lp",
  })
  assert.equal(getLandingPageHostname("creator", "lpf"), "creator-lpf.tpw.my.id")
})

test("root and reserved service subdomains are not treated as tenants", () => {
  for (const hostname of [
    "tpw.my.id",
    "app.tpw.my.id",
    "api.tpw.my.id",
    "n8n.tpw.my.id",
    "portainer.tpw.my.id",
    "portal.tpw.my.id",
    "waha.tpw.my.id",
    "www.tpw.my.id",
  ]) {
    assert.equal(getLandingPageDomain(hostname), null, hostname)
  }
})

test("well-formed unknown tenant hosts resolve as tenant candidates for 404 lookup", () => {
  assert.deepEqual(getLandingPageDomain("not-a-real-tenant.tpw.my.id"), {
    slug: "not-a-real-tenant",
    domainType: "lp",
  })
  assert.equal(getLandingPageDomain("bad..host.tpw.my.id"), null)
  assert.equal(getLandingPageDomain("other.example.com"), null)
})
