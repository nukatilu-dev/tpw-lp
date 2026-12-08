import { getTemplateMaster, type TemplateMasterDefinition } from "./master"
import type { CoreTemplateKey } from "./registry"

export type QAStatus = "PASS" | "FAIL" | "BLOCKED" | "N/A"
export type QAStage = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H" | "I" | "J" | "K" | "L"
export type TemplateQATestResult = {
  id: string
  templateKey: CoreTemplateKey
  stage: QAStage
  title: string
  required: boolean
  status: QAStatus
  startedAt: string
  finishedAt: string
  error?: string
  evidence: Record<string, unknown>
}

export type TemplateQARun = {
  id: string
  templateKey: CoreTemplateKey
  masterVersion: string
  exampleVersion: string
  runnerVersion: string
  startedAt: string
  finishedAt: string
  status: "PASS" | "FAIL" | "BLOCKED"
  approvalEligible: boolean
  results: TemplateQATestResult[]
  evidenceScreenshot?: string
}
export type QACheck =
  | "admin-auth"
  | "owner-denied"
  | "header"
  | "logo"
  | "navigation"
  | "hero"
  | "hero-media"
  | "primary-content"
  | "gallery"
  | "contact"
  | "social"
  | "maps"
  | "video"
  | "floating-whatsapp"
  | "desktop-responsive"
  | "mobile-responsive"
  | "full-preview"
  | "editor-integration"
  | "publish-dashboard"
  | "global-integration"

export type TemplateQACase = {
  id: string
  templateKey: CoreTemplateKey
  stage: QAStage
  title: string
  required: boolean
  check: QACheck
  notApplicableReason?: string
  deferredUntil?: "stage-2" | "stage-3" | "stage-4"
}

const PREFIX: Record<CoreTemplateKey, string> = {
  "business-profile": "BP",
  "digital-menu": "DM",
  "product-catalog": "PC",
  "creative-portfolio": "CP",
  "personal-cv": "CV",
}

const PRIMARY_SECTION: Record<CoreTemplateKey, string> = {
  "business-profile": "services",
  "digital-menu": "products",
  "product-catalog": "products",
  "creative-portfolio": "projects",
  "personal-cv": "experience",
}

export function createTemplateQACases(
  templateKey: CoreTemplateKey,
  master: TemplateMasterDefinition = getTemplateMaster(templateKey),
): TemplateQACase[] {
  const prefix = PREFIX[templateKey]
  const section = (id: string) => master.layout.sections.find((item) => item.id === id)
  const gallery = section("gallery")
  const heroMedia = master.media.images.some((item) => item.placement.toLowerCase().includes("hero") || item.placement.toLowerCase().includes("header profil"))
  const socialEnabled = master.sharedComponents.social.enabled
  const mapsEnabled = master.sharedComponents.maps.enabled
  const videoEnabled = master.sharedComponents.video.enabled

  return [
    { id: `${prefix}-A-001`, templateKey, stage: "A", title: "Admin sign-in and Master authorization", required: true, check: "admin-auth" },
    { id: `${prefix}-A-002`, templateKey, stage: "A", title: "Owner is denied Admin Master access", required: true, check: "owner-denied" },
    { id: `${prefix}-B-001`, templateKey, stage: "B", title: "Header identity and navigation render", required: true, check: "header" },
    { id: `${prefix}-B-002`, templateKey, stage: "B", title: "Logo respects Master bounds and contain behavior", required: false, check: "logo", notApplicableReason: "Example does not provide a logo asset." },
    { id: `${prefix}-B-003`, templateKey, stage: "B", title: "Header navigation targets available sections", required: true, check: "navigation" },
    { id: `${prefix}-C-001`, templateKey, stage: "C", title: "Hero title and composition render", required: true, check: "hero" },
    { id: `${prefix}-C-002`, templateKey, stage: "C", title: "Hero/profile media loads with configured ratio", required: heroMedia, check: "hero-media", notApplicableReason: "This Master has no required hero/profile media." },
    { id: `${prefix}-D-001`, templateKey, stage: "D", title: `Primary ${PRIMARY_SECTION[templateKey]} content renders`, required: true, check: "primary-content" },
    { id: `${prefix}-E-001`, templateKey, stage: "E", title: "Gallery follows template section configuration", required: !!gallery?.required, check: "gallery", notApplicableReason: "Gallery is optional or not used by this Master." },
    { id: `${prefix}-F-001`, templateKey, stage: "F", title: "Contact component follows Master placement and data", required: master.sharedComponents.contact.enabled, check: "contact", notApplicableReason: "Contact component is disabled by this Master." },
    { id: `${prefix}-F-002`, templateKey, stage: "F", title: "Social links use allowed platforms and render", required: false, check: "social", notApplicableReason: socialEnabled ? "Example has no social links to verify." : "Social component is disabled by this Master." },
    { id: `${prefix}-G-001`, templateKey, stage: "G", title: "Maps behavior follows Master configuration", required: mapsEnabled, check: "maps", notApplicableReason: "Maps are disabled by this Master." },
    { id: `${prefix}-G-002`, templateKey, stage: "G", title: "Video embed follows Master configuration", required: false, check: "video", notApplicableReason: videoEnabled ? "Example has no valid video embed." : "Video is disabled by this Master." },
    { id: `${prefix}-G-003`, templateKey, stage: "G", title: "Floating WhatsApp follows example feature configuration", required: false, check: "floating-whatsapp", notApplicableReason: "WhatsApp Marketing is not enabled in the example." },
    { id: `${prefix}-H-001`, templateKey, stage: "H", title: "Desktop layout has no horizontal overflow", required: true, check: "desktop-responsive" },
    { id: `${prefix}-H-002`, templateKey, stage: "H", title: "Mobile layout has no horizontal overflow", required: true, check: "mobile-responsive" },
    { id: `${prefix}-I-001`, templateKey, stage: "I", title: "Full Master preview renders configured sections", required: true, check: "full-preview" },
    { id: `${prefix}-J-001`, templateKey, stage: "J", title: "Owner Editor consumes saved Master fields", required: false, check: "editor-integration", deferredUntil: "stage-2" },
    { id: `${prefix}-K-001`, templateKey, stage: "K", title: "Publish and Dashboard use saved Master", required: false, check: "publish-dashboard", deferredUntil: "stage-3" },
    { id: `${prefix}-L-001`, templateKey, stage: "L", title: "Admin, Referral, and TPW-LP global integration", required: false, check: "global-integration", deferredUntil: "stage-4" },
  ]
}

export function isTemplateQAApproved(results: Array<Pick<TemplateQACase, "id" | "required"> & { status: QAStatus }>): boolean {
  return results.filter((result) => result.required).every((result) => result.status === "PASS")
}

export function collectLatestRequiredResults(
  cases: TemplateQACase[],
  runs: TemplateQARun[],
  masterVersion: string,
  exampleVersion: string,
): Array<Pick<TemplateQACase, "id" | "required" | "title" | "stage"> & { status: QAStatus; runId?: string }> {
  return collectLatestQAResults(cases, runs, masterVersion, exampleVersion).filter((result) => result.required)
}

export function collectLatestQAResults(
  cases: TemplateQACase[],
  runs: TemplateQARun[],
  masterVersion: string,
  exampleVersion: string,
): Array<Pick<TemplateQACase, "id" | "required" | "title" | "stage" | "check" | "deferredUntil"> & { status: QAStatus; runId?: string; evidence?: Record<string, unknown>; error?: string }> {
  const latest = new Map<string, { status: QAStatus; runId: string; evidence?: Record<string, unknown>; error?: string }>()
  for (const run of runs) {
    if (run.masterVersion !== masterVersion || run.exampleVersion !== exampleVersion) continue
    for (const result of run.results) latest.set(result.id, { status: result.status, runId: run.id, evidence: result.evidence, error: result.error })
  }
  return cases.map((testCase) => ({
    ...testCase,
    status: latest.get(testCase.id)?.status ?? "BLOCKED",
    runId: latest.get(testCase.id)?.runId,
    evidence: latest.get(testCase.id)?.evidence,
    error: latest.get(testCase.id)?.error,
  }))
}

export function templateFingerprint(value: unknown): string {
  const serialized = JSON.stringify(value)
  let hash = 2166136261
  for (let index = 0; index < serialized.length; index += 1) {
    hash = Math.imul(hash ^ serialized.charCodeAt(index), 16777619)
  }
  return `1-${(hash >>> 0).toString(16).padStart(8, "0")}`
}
