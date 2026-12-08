import { randomUUID } from "node:crypto"
import { chromium, type Browser, type Page } from "playwright"
import { isTemplateMasterDefinition, type TemplateMasterDefinition } from "./master"
import { createTemplateQACases, templateFingerprint, type QAStatus, type TemplateQACase, type TemplateQARun, type TemplateQATestResult } from "./qa-catalog"
import type { CoreTemplateKey } from "./registry"

export type TemplateQAOptions = {
  baseUrl: string
  adminEmail: string
  adminPassword: string
  ownerEmail: string
  ownerPassword: string
  templateKey: CoreTemplateKey
  masterDefinition: TemplateMasterDefinition
  exampleContent: Record<string, unknown>
  onlyTestId?: string
}

const PRIMARY_SECTION: Record<CoreTemplateKey, string> = {
  "business-profile": "services",
  "digital-menu": "products",
  "product-catalog": "products",
  "creative-portfolio": "projects",
  "personal-cv": "experience",
}

function blocked(testCase: TemplateQACase, reason: string): TemplateQATestResult {
  const now = new Date().toISOString()
  return { ...testCase, status: "BLOCKED", startedAt: now, finishedAt: now, evidence: { reason } }
}

async function login(page: Page, baseUrl: string, email: string, password: string, destination: RegExp) {
  await page.goto(new URL("/login", baseUrl).toString(), { waitUntil: "domcontentloaded" })
  await page.getByLabel("Email address").fill(email)
  await page.getByLabel("Password").fill(password)
  await Promise.all([
    page.waitForURL(destination, { timeout: 15000 }),
    page.getByRole("button", { name: "Masuk ke akun" }).click(),
  ])
}

export async function runTemplateMasterQASuite(options: TemplateQAOptions): Promise<TemplateQARun> {
  const startedAt = new Date().toISOString()
  const id = randomUUID()
  const templateKey = options.templateKey
  const allCases = createTemplateQACases(options.templateKey, options.masterDefinition)
  const requestedCase = options.onlyTestId ? allCases.find((testCase) => testCase.id === options.onlyTestId) : undefined
  if (options.onlyTestId && !requestedCase) throw new Error("Test ID tidak cocok dengan template.")
  const cases = options.onlyTestId
    ? allCases.filter((testCase) => testCase.id === options.onlyTestId || testCase.check === "admin-auth")
    : allCases
  const results: TemplateQATestResult[] = []
  const pageErrors: string[] = []
  let browser: Browser | undefined
  let page: Page | undefined
  let adminAuthenticated = false
  let example = options.exampleContent
  let savedMaster = options.masterDefinition
  const record = async (testCase: TemplateQACase, check: () => Promise<Record<string, unknown> | "N/A">) => {
    const caseStartedAt = new Date().toISOString()
    try {
      const evidence = await check()
      results.push({ ...testCase, status: evidence === "N/A" ? "N/A" : "PASS", startedAt: caseStartedAt, finishedAt: new Date().toISOString(), evidence: evidence === "N/A" ? { reason: testCase.notApplicableReason ?? "Tidak relevan untuk contoh Master." } : evidence })
    } catch (error) {
      results.push({ ...testCase, status: "FAIL", startedAt: caseStartedAt, finishedAt: new Date().toISOString(), error: error instanceof Error ? error.message : String(error), evidence: { url: page?.url(), pageErrors: [...pageErrors], screenshotRunId: id } })
    }
  }

  try {
    browser = await chromium.launch({ headless: true })
    const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    page = await adminContext.newPage()
    page.on("pageerror", (error) => pageErrors.push(error.message))

    const adminCase = cases.find((testCase) => testCase.check === "admin-auth")!
    await record(adminCase, async () => {
      await login(page!, options.baseUrl, options.adminEmail, options.adminPassword, /\/admin(?:\/|$)/)
      await page!.goto(new URL("/admin/template-guides", options.baseUrl).toString(), { waitUntil: "domcontentloaded" })
      await page!.getByRole("heading", { name: "Template Master" }).waitFor({ timeout: 10000 })
      adminAuthenticated = true
      return { url: page!.url(), heading: "Template Master", authorization: "admin-allowed" }
    })

    const ownerCase = cases.find((testCase) => testCase.check === "owner-denied")
    if (ownerCase && (!options.ownerEmail || !options.ownerPassword)) {
      results.push(blocked(ownerCase, "TPW_LP_QA_OWNER_EMAIL/PASSWORD belum tersedia."))
    } else if (ownerCase) {
      await record(ownerCase, async () => {
        const ownerContext = await browser!.newContext()
        const ownerPage = await ownerContext.newPage()
        try {
          await login(ownerPage, options.baseUrl, options.ownerEmail, options.ownerPassword, /\/dashboard(?:\/|$)/)
          await ownerPage.goto(new URL("/admin/template-guides", options.baseUrl).toString(), { waitUntil: "domcontentloaded" })
          await ownerPage.waitForURL(/\/dashboard(?:\?|$|\/)/, { timeout: 10000 })
          return { url: ownerPage.url(), authorization: "owner-denied" }
        } finally {
          await ownerContext.close()
        }
      })
    }

    if (adminAuthenticated) {
      const response = await page.request.get(new URL(`/api/admin/template-guides?key=${options.templateKey}`, options.baseUrl).toString())
      if (!response.ok()) throw new Error(`Master API GET gagal (${response.status()}).`)
      const payload = await response.json() as { guide?: { content?: Record<string, unknown> }; masterDefinition?: unknown }
      if (!isTemplateMasterDefinition(payload.masterDefinition, options.templateKey)) throw new Error("Master tersimpan tidak valid.")
      if (!payload.guide?.content || typeof payload.guide.content !== "object") throw new Error("Simpan Master dan contoh konten sebelum menjalankan QA.")
      savedMaster = payload.masterDefinition
      example = { ...payload.guide.content }
      delete example.masterDefinition
      delete example.qaRuns
      delete example.masterApproval
      await page.goto(new URL(`/dashboard/template-preview?template=${options.templateKey}`, options.baseUrl).toString(), { waitUntil: "domcontentloaded" })
      await page.locator(`[data-master-template="${options.templateKey}"]`).waitFor({ timeout: 15000 })
    }

    for (const testCase of cases) {
      if (["admin-auth", "owner-denied"].includes(testCase.check)) continue
      if (testCase.deferredUntil) {
        results.push(blocked(testCase, `Menunggu persetujuan ${testCase.deferredUntil}.`))
        continue
      }
      if (!adminAuthenticated || !page) {
        results.push(blocked(testCase, "Admin staging belum terautentikasi."))
        continue
      }

      await record(testCase, async () => {
        const site = page!.locator(`[data-master-template="${options.templateKey}"]`)
        if (testCase.check === "header") {
          const header = site.locator(".tpw-section-header")
          const text = (await header.innerText()).trim()
          if (!text) throw new Error("Header tidak memiliki identitas.")
          return { selector: ".tpw-section-header", text: text.slice(0, 300) }
        }
        if (testCase.check === "logo") {
          const logo = site.locator(".tpw-header-logo").first()
          if (!await logo.count()) return "N/A"
          const bounds = await logo.evaluate((image) => {
            const rect = image.getBoundingClientRect()
            return { objectFit: getComputedStyle(image).objectFit, width: rect.width, height: rect.height, naturalWidth: (image as HTMLImageElement).naturalWidth }
          })
          if (bounds.objectFit !== "contain") throw new Error(`object-fit ${bounds.objectFit}, expected contain`)
          if (bounds.width > savedMaster.media.logo.maxWidth + 1 || bounds.height > savedMaster.media.logo.maxHeight + 1) throw new Error("Logo melebihi max bounds Master.")
          if (!bounds.naturalWidth) throw new Error("Logo gagal decode.")
          return { selector: ".tpw-header-logo", ...bounds, maxWidth: savedMaster.media.logo.maxWidth, maxHeight: savedMaster.media.logo.maxHeight }
        }
        if (testCase.check === "navigation") {
          const links = await site.locator(".tpw-header-nav a").evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).getAttribute("href") ?? ""))
          if (!links.length) throw new Error("Header navigation tidak ditemukan.")
          const missing = links.filter((href) => !href.startsWith("#ue-section-") || !document.getElementById(href.slice(1)))
          if (missing.length) throw new Error(`Target navigation tidak ditemukan: ${missing.join(", ")}`)
          return { selector: ".tpw-header-nav a", links }
        }
        if (testCase.check === "hero") {
          const hero = site.locator(".tpw-section-hero")
          const title = (await hero.locator("h1").first().innerText()).trim()
          if (!title) throw new Error("Hero tidak memiliki headline.")
          return { selector: ".tpw-section-hero h1", title, masterHero: savedMaster.layout.hero }
        }
        if (testCase.check === "hero-media") {
          const media = site.locator(".tpw-section-hero img, .tpw-header-avatar").first()
          if (!await media.count()) return "N/A"
          const image = await media.evaluate((node) => ({ src: (node as HTMLImageElement).currentSrc, width: (node as HTMLImageElement).naturalWidth, height: (node as HTMLImageElement).naturalHeight }))
          if (!image.width || !image.height) throw new Error("Hero/profile media gagal decode.")
          return { selector: ".tpw-section-hero img, .tpw-header-avatar", ...image }
        }
        if (testCase.check === "primary-content") {
          const id = PRIMARY_SECTION[options.templateKey]
          const primary = site.locator(`#ue-section-${id}`)
          const text = (await primary.innerText()).trim()
          if (!text) throw new Error(`Primary section ${id} tidak ada atau kosong.`)
          return { selector: `#ue-section-${id}`, textLength: text.length }
        }
        if (testCase.check === "gallery") {
          if (!savedMaster.layout.sections.some((section) => section.id === "gallery" && section.enabled)) return "N/A"
          const gallery = site.locator(".tpw-gallery-section")
          if (!await gallery.count()) return "N/A"
          const images = await gallery.locator("img").evaluateAll((nodes) => nodes.map((node) => ({ src: (node as HTMLImageElement).currentSrc, width: (node as HTMLImageElement).naturalWidth })))
          if (!images.length) return "N/A"
          if (images.some((image) => !image.width)) throw new Error("Ada foto galeri yang gagal decode.")
          return { selector: ".tpw-gallery-section img", imageCount: images.length, images }
        }
        if (testCase.check === "contact") {
          if (!savedMaster.sharedComponents.contact.enabled) return "N/A"
          const contact = site.locator(".tpw-contact-group")
          const text = (await contact.innerText()).trim()
          if (!text) throw new Error("Contact component tidak terlihat atau kosong.")
          return { selector: ".tpw-contact-group", text: text.slice(0, 300) }
        }
        if (testCase.check === "social") {
          if (!savedMaster.sharedComponents.social.enabled) return "N/A"
          const links = await site.locator(".tpw-social-icons a").evaluateAll((nodes) => nodes.map((node) => ({ label: node.getAttribute("aria-label"), href: (node as HTMLAnchorElement).href })))
          if (!links.length) return "N/A"
          const allowed = new Set(savedMaster.sharedComponents.social.platforms)
          if (links.some((link) => !allowed.has(String(link.label).toLowerCase()))) throw new Error("Social platform tidak sesuai allowlist Master.")
          return { selector: ".tpw-social-icons a", links }
        }
        if (testCase.check === "maps") {
          if (!savedMaster.sharedComponents.maps.enabled) return "N/A"
          const frame = site.locator(".tpw-contact-map iframe").first()
          if (!await frame.count()) return "N/A"
          const src = await frame.getAttribute("src")
          if (!src?.startsWith("https://www.google.com/maps")) throw new Error("Maps embed URL tidak valid.")
          return { selector: ".tpw-contact-map iframe", src }
        }
        if (testCase.check === "video") {
          if (!savedMaster.sharedComponents.video.enabled) return "N/A"
          const frame = site.locator(".tpw-video iframe").first()
          if (!await frame.count()) return "N/A"
          const src = await frame.getAttribute("src")
          if (!src?.startsWith("https://www.youtube-nocookie.com/embed/") && !src?.startsWith("https://player.vimeo.com/video/")) throw new Error("Video embed memakai provider yang tidak didukung.")
          return { selector: ".tpw-video iframe", src }
        }
        if (testCase.check === "floating-whatsapp") {
          const whatsapp = example.whatsappMarketing as { enabled?: boolean; phone?: string } | undefined
          if (!whatsapp?.enabled || !whatsapp.phone) return "N/A"
          const link = site.locator(".tpw-marketing-whatsapp").first()
          if (!await link.count()) throw new Error("WhatsApp Marketing aktif tetapi tombol floating tidak dirender.")
          return { selector: ".tpw-marketing-whatsapp", href: await link.getAttribute("href") }
        }
        if (testCase.check === "desktop-responsive" || testCase.check === "mobile-responsive") {
          const viewport = testCase.check === "desktop-responsive" ? { width: 1440, height: 900 } : { width: 390, height: 844 }
          await page!.setViewportSize(viewport)
          const metrics = await page!.evaluate(() => ({ viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }))
          if (metrics.scroll > metrics.viewport + 1) throw new Error(`Horizontal overflow ${metrics.scroll - metrics.viewport}px.`)
          return { selector: ".tpw-universal-site", ...metrics }
        }
        if (testCase.check === "full-preview") {
          const ids = await site.locator(":scope > [id^='ue-section-']").evaluateAll((nodes) => nodes.map((node) => node.id.replace("ue-section-", "")))
          if (!ids.includes("header") || !ids.includes("hero")) throw new Error("Header atau Hero tidak dirender.")
          let previous = -1
          for (const id of ids) {
            const order = savedMaster.layout.sectionOrder.indexOf(id)
            if (order >= 0 && order < previous) throw new Error("Urutan section berbeda dari Master.")
            if (order >= 0) previous = order
          }
          if (pageErrors.length) throw new Error(`Browser error: ${pageErrors.join("; ")}`)
          return { selector: `[data-master-template="${options.templateKey}"]`, sectionIds: ids, pageErrors }
        }
        return { reason: "Test ini menunggu tahap integrasi." }
      })
    }

    const failed = results.some((result) => result.required && result.status === "FAIL")
    const blockedRun = results.some((result) => result.required && result.status === "BLOCKED")
    let evidenceScreenshot: string | undefined
    if (results.some((result) => result.status === "FAIL") && page) {
      const screenshot = await page.screenshot({ type: "jpeg", quality: 35, fullPage: false })
      if (screenshot.byteLength <= 180_000) evidenceScreenshot = `data:image/jpeg;base64,${screenshot.toString("base64")}`
    }
    return {
      id,
      templateKey,
      masterVersion: templateFingerprint(savedMaster),
      exampleVersion: templateFingerprint(example),
      runnerVersion: "1.0.0",
      startedAt,
      finishedAt: new Date().toISOString(),
      status: failed ? "FAIL" : blockedRun ? "BLOCKED" : "PASS",
      approvalEligible: !options.onlyTestId && !failed && !blockedRun && results.filter((result) => result.required).every((result) => result.status === "PASS"),
      results,
      evidenceScreenshot,
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    for (const testCase of cases) {
      if (!results.some((result) => result.id === testCase.id)) results.push(blocked(testCase, reason))
    }
    return {
      id,
      templateKey,
      masterVersion: templateFingerprint(options.masterDefinition),
      exampleVersion: templateFingerprint({}),
      runnerVersion: "1.0.0",
      startedAt,
      finishedAt: new Date().toISOString(),
      status: "BLOCKED",
      approvalEligible: false,
      results,
    }
  } finally {
    await browser?.close()
  }
}
