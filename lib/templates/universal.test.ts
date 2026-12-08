import assert from "node:assert/strict"
import test from "node:test"
import { toUniversalDocument } from "./universal"
import { cloneTemplateMaster } from "./master"

test("preserves legacy feature switches and contact values", () => {
  const document = toUniversalDocument("business-profile", {
    businessName: "Example business",
    contact: {
      email: "hello@example.test",
      phone: "+62 812 3456 7890",
      whatsapp: "6281234567890",
      address: "Bandung",
    },
    social: {
      instagram: "https://instagram.com/example",
      behance: "https://behance.net/example",
    },
    location: { name: "Bandung", address: "Bandung" },
    video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs" },
    features: {
      contact: false,
      social: false,
      whatsapp: false,
      location: false,
      video: false,
    },
  })

  const contact = document.sections.find((section) => section.type === "contact")
  const video = document.sections.find((section) => section.type === "video")

  assert.ok(contact)
  assert.equal(contact.visible, false)
  assert.equal(contact.content.email, "hello@example.test")
  assert.equal(contact.content.phone, "+62 812 3456 7890")
  assert.equal(contact.content.whatsapp, undefined)
  assert.equal(contact.content.social, undefined)
  assert.equal(contact.content.googleMapsUrl, "")
  assert.equal(contact.content.mapsEmbedUrl, "")
  assert.ok(video)
  assert.equal(video.visible, false)
})

test("keeps enabled and unspecified legacy features visible", () => {
  const document = toUniversalDocument("business-profile", {
    contact: { email: "hello@example.test", phone: "081234567890", whatsapp: "6281234567890" },
    social: { behance: "https://behance.net/example", dribbble: "https://dribbble.com/example" },
    location: { name: "Bandung", address: "Bandung" },
    video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs" },
  })

  const contact = document.sections.find((section) => section.type === "contact")
  const video = document.sections.find((section) => section.type === "video")
  const social = contact?.content.social as Record<string, unknown>

  assert.equal(contact?.visible, true)
  assert.equal(contact?.content.email, "hello@example.test")
  assert.equal(contact?.content.phone, "081234567890")
  assert.equal(contact?.content.whatsapp, "6281234567890")
  assert.equal(social.behance, "https://behance.net/example")
  assert.equal(social.dribbble, "https://dribbble.com/example")
  assert.equal(video?.visible, true)
  assert.match(String(contact?.content.mapsEmbedUrl), /output=embed/)
})

test("maps Creative Portfolio story paths back to the saved content", () => {
  const document = toUniversalDocument("creative-portfolio", {
    creatorName: "Karsa Studio",
    studioStoryTitle: "Cerita studio",
    studioStory: "Kami bekerja dekat dengan pemilik usaha.",
  })

  const about = document.sections.find((section) => section.type === "about")

  assert.equal(about?.content.title, "Cerita studio")
  assert.equal(about?.content.titlePath, "studioStoryTitle")
  assert.equal(about?.content.description, "Kami bekerja dekat dengan pemilik usaha.")
  assert.equal(about?.content.descriptionPath, "studioStory")
})

test("applies saved Master section order, visibility, theme, and logo limits", () => {
  const master = cloneTemplateMaster("business-profile")
  master.layout.sectionOrder = ["header", "hero", "contact", "about", "video", "gallery", "products", "services", "benefits"]
  master.layout.sections.find((section) => section.id === "services")!.enabled = false
  master.theme.palette.primary = "#123456"
  master.media.logo.maxWidth = 72

  const document = toUniversalDocument("business-profile", {
    businessName: "Example business",
    services: [{ title: "Service", description: "Details" }],
  }, master)

  assert.deepEqual(document.sections.map((section) => section.id), ["header", "hero", "contact", "about", "services"])
  assert.equal(document.sections.find((section) => section.id === "services")?.visible, false)
  assert.equal(document.sections.find((section) => section.id === "services")?.layout, "service-grid")
  assert.equal(document.theme.primary, "#123456")
  assert.equal(document.masterDefinition?.media.logo.maxWidth, 72)
})

test("Master shared component switches govern contact, social, maps, and video", () => {
  const master = cloneTemplateMaster("creative-portfolio")
  master.sharedComponents.contact.enabled = false
  master.sharedComponents.social.enabled = false
  master.sharedComponents.video.enabled = false

  const document = toUniversalDocument("creative-portfolio", {
    creatorName: "Example Studio",
    contact: { email: "hello@example.test", whatsapp: "6281234567890", address: "Bandung" },
    social: { instagram: "https://instagram.com/example" },
    location: { name: "Bandung", address: "Bandung" },
    video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs" },
  }, master)

  const contact = document.sections.find((section) => section.type === "contact")
  const video = document.sections.find((section) => section.type === "video")

  assert.equal(contact?.visible, false)
  assert.equal(contact?.content.social, undefined)
  assert.equal(contact?.content.googleMapsUrl, "")
  assert.equal(contact?.content.mapsEmbedUrl, "")
  assert.equal(video?.visible, false)
})

test("keeps stored legacy theme behavior until a Master is explicitly supplied", () => {
  const document = toUniversalDocument("business-profile", {
    _tpw: { themeKey: "editorial", theme: { primary: "#123456" } },
  })

  assert.equal(document.themeKey, "editorial")
  assert.equal(document.theme.primary, "#123456")
  assert.equal(document.masterDefinition, undefined)
})

test("uses a compatible partial Master snapshot with canonical defaults", () => {
  const document = toUniversalDocument("business-profile", {
    businessName: "Example business",
    masterDefinition: {
      version: 1,
      key: "business-profile",
      theme: { defaultPreset: "dark" },
    },
  })

  assert.equal(document.masterDefinition?.theme.defaultPreset, "dark")
  assert.equal(document.masterDefinition?.fields.some((field) => field.path === "businessName"), true)
  assert.equal(document.theme.themeVariant, "dark")
})

test("uses the embedded Master snapshot for Published section visibility and ordering", () => {
  const master = cloneTemplateMaster("digital-menu")
  master.layout.sectionOrder = ["header", "hero", "contact", "gallery", "products", "video"]
  master.layout.sections.find((section) => section.id === "gallery")!.enabled = false
  master.theme.palette.primary = "#123456"
  const document = toUniversalDocument("digital-menu", {
    restaurantName: "Kedai Sore",
    gallery: ["/gallery/photo.webp"],
    masterDefinition: master,
  })

  assert.deepEqual(document.sections.map((section) => section.id), ["header", "hero", "contact", "gallery", "products"])
  assert.equal(document.sections.find((section) => section.id === "gallery")?.visible, false)
  assert.equal(document.theme.primary, "#123456")
  assert.equal(document.masterDefinition?.key, "digital-menu")
})