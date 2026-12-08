import assert from "node:assert/strict"
import test from "node:test"
import { cloneTemplateMaster, getEnabledTemplateMasterFields, getTemplateMaster, isTemplateMasterDefinition, resolveTemplateMaster, TEMPLATE_MASTERS } from "./master"
import { LEGACY_TEMPLATE_DESIGNS, TEMPLATE_DESIGNS } from "./registry"

const activeKeys = [
  "business-profile",
  "digital-menu",
  "product-catalog",
  "creative-portfolio",
  "personal-cv",
] as const

test("defines the five required active Template Masters", () => {
  assert.deepEqual(Object.keys(TEMPLATE_MASTERS).sort(), [...activeKeys].sort())
  for (const key of activeKeys) {
    const master = TEMPLATE_MASTERS[key]
    assert.equal(master.active, true)
    assert.equal(master.key, key)
    assert.equal(isTemplateMasterDefinition(master, key), true)
    assert.ok(master.name)
    assert.ok(master.identity.character)
    assert.ok(master.identity.purpose)
    assert.ok(master.identity.audience)
    assert.ok(master.layout.desktop)
    assert.ok(master.layout.mobile)
    assert.ok(master.theme.typography.heading)
    assert.ok(master.theme.typography.body)
    assert.ok(master.example.brand)
    assert.match(master.example.heroImage, /^\/template-guides\//)
    assert.ok(master.example.visualDescription)
  }
})

test("each Template Master has coherent sections, field needs, and shared components", () => {
  for (const master of Object.values(TEMPLATE_MASTERS)) {
    const sectionIds = master.layout.sections.map((section) => section.id)
    assert.deepEqual(new Set(master.layout.sectionOrder), new Set(sectionIds))
    assert.equal(new Set(sectionIds).size, sectionIds.length)
    assert.ok(master.layout.sections.filter((section) => section.required).every((section) => section.enabled))
    assert.ok(master.fields.length > 0)
    assert.ok(master.fields.some((field) => field.path === "images.logo"))
    assert.ok(master.fields.some((field) => field.path.startsWith("contact.")))
    assert.ok(master.fields.some((field) => field.path === "social"))
    assert.ok(master.fields.some((field) => field.path === "location"))
    assert.ok(master.fields.some((field) => field.path === "video.url"))
    assert.ok(master.sharedComponents.contact.fields.length > 0)
    assert.ok(master.sharedComponents.social.platforms.length > 0)
    assert.ok(master.sharedComponents.maps.placement)
    assert.ok(master.sharedComponents.video.providers.length > 0 || !master.sharedComponents.video.enabled)

    assert.equal(master.media.logo.objectFit, "contain")
    assert.equal(master.media.logo.preserveAspectRatio, true)
    assert.equal(master.media.logo.allowCrop, false)
    assert.ok(master.media.logo.maxWidth > 0)
    assert.ok(master.media.logo.maxHeight > 0)
    assert.ok(master.media.logo.placement)
    assert.ok(master.interactions.length > 0)
  }
})

test("each active Master declares existing contact, media, and gallery controls", () => {
  for (const key of activeKeys) {
    const master = TEMPLATE_MASTERS[key]
    const paths = new Set(master.fields.map((field) => field.path))
    assert.ok(paths.has("contact.name"), `${key} should retain the contact name field`)
    assert.ok(paths.has("contact.whatsappMessage"), `${key} should retain the contact message field`)
    assert.ok(paths.has("video.title"), `${key} should define the video title field`)
    assert.ok(paths.has("video.description"), `${key} should define the video description field`)
    assert.ok(paths.has("gallery"), `${key} should define the gallery field`)
    assert.deepEqual(
      master.fields.find((field) => field.path === "location")?.children?.map((field) => field.path),
      ["name", "address", "googleMapsUrl", "embedUrl"],
    )
  }
})

test("template-specific field models differ and do not impose global image/text quotas", () => {
  const fieldPaths = activeKeys.map((key) => TEMPLATE_MASTERS[key].fields.map((field) => field.path).join("|"))
  assert.equal(new Set(fieldPaths).size, activeKeys.length)

  for (const key of activeKeys) {
    const master = TEMPLATE_MASTERS[key]
    assert.equal("maxTextFields" in master, false)
    assert.equal("maxImages" in master, false)
    assert.ok(master.media.images.every((image) => image.path && image.placement && image.aspectRatio))
  }
})

test("Gallery Photo remains resolvable but is not an active category", () => {
  const legacy = getTemplateMaster("gallery-photo")
  assert.equal(legacy.key, "gallery-photo")
  assert.equal(legacy.active, false)
  assert.equal(LEGACY_TEMPLATE_DESIGNS["gallery-photo"].hero, legacy.layout.hero)
})

test("legacy design exports are derived from canonical Master definitions", () => {
  for (const key of activeKeys) {
    assert.equal(TEMPLATE_DESIGNS[key].hero, TEMPLATE_MASTERS[key].layout.hero)
    assert.equal(TEMPLATE_DESIGNS[key].description, TEMPLATE_MASTERS[key].identity.purpose)
  }
})

test("saved Master overrides resolve through the same canonical contract", () => {
  const savedMaster = cloneTemplateMaster("creative-portfolio")
  savedMaster.theme.defaultPreset = "light"
  savedMaster.layout.desktop = "Admin approved composition."
  const resolved = resolveTemplateMaster("creative-portfolio", savedMaster)

  assert.equal(resolved.layout.desktop, "Admin approved composition.")
  assert.equal(resolved.theme.defaultPreset, "light")
  assert.equal(resolved.identity.purpose, TEMPLATE_MASTERS["creative-portfolio"].identity.purpose)
})

test("incomplete compatible Master data merges over canonical defaults", () => {
  const resolved = resolveTemplateMaster("digital-menu", {
    version: 1,
    key: "digital-menu",
    layout: { desktop: "Saved desktop composition." },
    theme: { defaultPreset: "light" },
  })

  assert.equal(resolved.layout.desktop, "Saved desktop composition.")
  assert.equal(resolved.theme.defaultPreset, "light")
  assert.ok(resolved.fields.some((field) => field.path === "categories"))
  assert.equal(isTemplateMasterDefinition(resolved, "digital-menu"), true)
})

test("enabled Master fields follow enabled sections", () => {
  const master = cloneTemplateMaster("business-profile")
  master.layout.sections.find((section) => section.id === "services")!.enabled = false

  const fields = getEnabledTemplateMasterFields(master)

  assert.equal(fields.some((field) => field.path === "services"), false)
  assert.equal(fields.some((field) => field.path === "businessName"), true)
})

test("Personal CV main activity photo uses the vertical 9:16 frame", () => {
  const master = TEMPLATE_MASTERS["personal-cv"]

  assert.equal(master.fields.find((field) => field.path === "officePhoto")?.aspectRatio, "9:16")
  assert.equal(master.media.images.find((image) => image.path === "officePhoto")?.aspectRatio, "9:16")
})

test("invalid saved Master key or version safely falls back to canonical definition", () => {
  assert.equal(resolveTemplateMaster("digital-menu", { key: "product-catalog", version: 1 }).key, "digital-menu")
  assert.equal(resolveTemplateMaster("digital-menu", { key: "digital-menu", version: 2 }).key, "digital-menu")
})