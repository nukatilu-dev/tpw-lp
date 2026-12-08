import type { TemplateKey } from "./registry"
import { hasCompatibleTemplateMaster, isTemplateMasterDefinition, resolveTemplateMaster, type TemplateMasterDefinition } from "./master"

export type UniversalDocument = {
  version: 1
  templateKey: TemplateKey
  themeKey: string
  theme: UniversalTheme
  sections: UniversalSection[]
  whatsappMarketing: { enabled: boolean; phone: string; message: string }
  imageFrames?: Record<string, ImageFrameSettings>
  textStyles?: Record<string, TextStyleSettings>
  businessProfileLayout?: BusinessProfileLayout
  masterDefinition?: TemplateMasterDefinition
}

export type ImageFrameSettings = {
  zoom: number
  x: number
  y: number
  brightness?: number
  contrast?: number
  aspectRatio?: string
}

export type TextStyleSettings = {
  fontFamily?: string
  color?: string
  fontSize?: number
  bold?: boolean
  italic?: boolean
  textAlign?: "left" | "center" | "right"
}

export type BusinessProfileLayout = "corporate-dark" | "clean-business" | "modern-teal"

export const BUSINESS_PROFILE_LAYOUTS: { key: BusinessProfileLayout; name: string; description: string }[] = [
  { key: "corporate-dark", name: "Corporate Dark", description: "Gelap, editorial, dengan aksen emas dan hero split." },
  { key: "clean-business", name: "Clean Business", description: "Putih dan lapang dengan hero foto lebar." },
  { key: "modern-teal", name: "Modern Teal", description: "Teal modern dengan hero asimetris dan kartu dinamis." },
]

export function isBusinessProfileLayout(value: unknown): value is BusinessProfileLayout {
  return value === "corporate-dark" || value === "clean-business" || value === "modern-teal"
}

export type UniversalSectionType =
  | "header" | "hero" | "about" | "services" | "products"
  | "skills" | "experience" | "education" | "gallery" | "benefits"
  | "contact" | "location" | "projects" | "video"

export type UniversalSection = {
  id: string
  type: UniversalSectionType
  visible: boolean
  layout: string
  content: Record<string, unknown>
}

export type UniversalTheme = {
  primary?: string
  accent?: string
  background?: string
  text?: string
  fontFamily?: string
  fontStyle?: string
  headerBackground?: string
  headerText?: string
  backgroundImage?: string
  backgroundOverlay?: string
  backgroundSize?: string
  backgroundPosition?: string
  backgroundRepeat?: string
  cardBackground?: string
  footerBackground?: string
  themeVariant?: string
}

type Data = Record<string, unknown>

function record(value: unknown): Data {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Data
    : {}
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function section(
  id: string,
  type: UniversalSectionType,
  content: Data,
  layout = "default",
): UniversalSection {
  return { id, type, visible: true, layout, content }
}

function themeFrom(data: Data): UniversalTheme {
  const meta = record(data._tpw)
  const theme = Object.keys(record(meta.theme)).length ? record(meta.theme) : record(data.theme)
  const images = record(data.images)
  return {
    primary: typeof theme.primary === "string" ? theme.primary : undefined,
    accent: typeof theme.accent === "string" ? theme.accent : undefined,
    background: typeof theme.background === "string" ? theme.background : undefined,
    text: typeof theme.text === "string" ? theme.text : undefined,
    fontFamily: typeof theme.fontFamily === "string" ? theme.fontFamily : undefined,
    fontStyle: typeof theme.fontStyle === "string" ? theme.fontStyle : undefined,
    headerBackground: typeof theme.headerBackground === "string" ? theme.headerBackground : undefined,
    headerText: typeof theme.headerText === "string" ? theme.headerText : undefined,
    backgroundImage: typeof theme.backgroundImage === "string"
      ? theme.backgroundImage
      : typeof images.background === "string" ? images.background : undefined,
    backgroundOverlay: typeof theme.backgroundOverlay === "string"
      ? theme.backgroundOverlay : undefined,
    backgroundSize: typeof theme.backgroundSize === "string" ? theme.backgroundSize : undefined,
    backgroundPosition: typeof theme.backgroundPosition === "string" ? theme.backgroundPosition : undefined,
    backgroundRepeat: typeof theme.backgroundRepeat === "string" ? theme.backgroundRepeat : undefined,
    cardBackground: typeof theme.cardBackground === "string" ? theme.cardBackground : undefined,
    footerBackground: typeof theme.footerBackground === "string" ? theme.footerBackground : undefined,
    themeVariant: typeof theme.themeVariant === "string" ? theme.themeVariant : undefined,
  }
}

function socialLinksFrom(value: unknown): Data {
  const social = record(value)
  const platforms = ["facebook", "instagram", "youtube", "tiktok", "linkedin", "website", "behance", "dribbble"]
  const links: Data = {}
  for (const platform of platforms) {
    if (typeof social[platform] === "string" && social[platform].trim()) links[platform] = social[platform]
  }
  if (!Object.keys(links).length) {
    const platform = typeof social.primaryPlatform === "string" ? social.primaryPlatform : ""
    const url = typeof social.primaryUrl === "string" ? social.primaryUrl.trim() : ""
    if (platforms.includes(platform) && url) links[platform] = url
  }
  return links
}

function heroCta(data: Data, label: string) {
  return {
    ctaLabel: typeof data.ctaLabel === "string" ? data.ctaLabel : label,
    ctaHref: typeof data.ctaHref === "string" ? data.ctaHref : "#ue-section-contact",
    ctaLabelPath: "ctaLabel",
    ctaHrefPath: "ctaHref",
  }
}

export function toUniversalDocument(
  templateKey: TemplateKey,
  input: Record<string, unknown>,
  masterInput?: unknown,
): UniversalDocument {
  const data = record(input)
  const masterDefinition = resolveTemplateMaster(templateKey, masterInput ?? data.masterDefinition)
  const useMasterVisuals = masterInput !== undefined
    || hasCompatibleTemplateMaster(data.masterDefinition, templateKey)
  const masterMapsEnabled = !useMasterVisuals || masterDefinition.sharedComponents.maps.enabled
  const contact = record(data.contact)
  const images = record(data.images)
  const social = socialLinksFrom(data.social)
  const meta = record(data._tpw)
  const features = record(data.features)
  const marketing = record(data.whatsappMarketing)
  const location = record(data.location)
  const video = record(data.video)
  const contactName = contact.name || data.businessName || data.fullName || data.restaurantName || data.brandName || data.creatorName || ""
  const googleMapsUrl = location.googleMapsUrl || location.mapUrl || data.googleMapsUrl || data.mapUrl || ""
  const mapsAddress = location.address || contact.address || ""
  const mapsQuery = [location.name, mapsAddress, contactName].filter((value) => typeof value === "string" && value.trim()).join(", ")
  const configuredMapEmbed = typeof location.embedUrl === "string" ? location.embedUrl : ""
  const mapsEmbedUrl = configuredMapEmbed.startsWith("https://www.google.com/maps/embed")
    ? configuredMapEmbed
    : mapsQuery ? `https://www.google.com/maps?q=${encodeURIComponent(mapsQuery)}&output=embed` : ""
  const featureOn = (key: string, fallback = true) =>
    typeof features[key] === "boolean" ? features[key] === true : fallback
  const locationContent = () => ({
    googleMapsUrl: featureOn("location") && masterMapsEnabled ? googleMapsUrl : "",
    mapsEmbedUrl: featureOn("location") && masterMapsEnabled ? mapsEmbedUrl : "",
  })
  const sections: UniversalSection[] = []

  switch (templateKey) {
    case "business-profile": {
      const name = data.businessName || "Nama Bisnis Anda"
      sections.push(
        section("header", "header", { name, logo: images.logo || "", namePath: "businessName", logoPath: "images.logo", social, nav: [{label:"Tentang",href:"about"},{label:"Layanan",href:"services"},{label:"Galeri",href:"gallery"},{label:"Kontak",href:"contact"}] }),
        section("hero", "hero", {
          title: data.headline || name,
          subtitle: data.tagline || "",
          introduction: data.introduction || "",
          image: images.hero || "",
          ...heroCta(data, "Hubungi Kami"),
          imagePath: "images.hero",
          titlePath: "headline",
          subtitlePath: "tagline",
          introductionPath: "introduction",
        }),
        section("about", "about", {
          title: data.aboutTitle || "Tentang Kami",
          description: data.about || "",
          titlePath: "aboutTitle",
          descriptionPath: "about",
        }),
        ...(list(data.advantages).length ? [section("benefits", "benefits", { items: list(data.advantages) })] : []),
        section("services", "services", { items: list(data.services) }),
        ...(list(data.products).length ? [section("products", "products", { mode: "catalog", items: list(data.products) })] : []),
        ...(list(data.gallery).length || images.product ? [section("gallery", "gallery", {
          title: typeof data.galleryTitle === "string" ? data.galleryTitle : "Galeri",
          images: list(data.gallery).length ? list(data.gallery) : [images.product].filter(Boolean),
        })] : []),
        section("contact", "contact", { ...contact, contactName, social, mapsAddress, ...locationContent() }),
        ...((typeof data.youtubeUrl === "string" && data.youtubeUrl.trim()) || (typeof video.url === "string" && video.url.trim()) || (typeof data.videoUrl === "string" && data.videoUrl.trim())
          ? [section("video", "video", { url: data.youtubeUrl || video.url || data.videoUrl, title: data.videoTitle || video.title || "Video profil", description: data.videoDescription || video.description || "Lihat cerita dan proses di balik contoh website ini." })]
          : []),
      )
      break
    }

    case "personal-cv":
      sections.push(
        section("header", "header", {
          name: data.fullName || "Nama Lengkap",
          profession: data.profession || "",
          logo: images.logo || "",
          photo: data.photo || "",
          photoPath: "photo",
          logoPath: "images.logo",
          namePath: "fullName",
          nav: [{label:"Profil",href:"about"},{label:"Keahlian",href:"skills"},{label:"Pengalaman",href:"experience"},{label:"Karya",href:"projects"},{label:"Kontak",href:"contact"}],
        }),
        section("hero", "hero", {
          title: data.headline || "",
          subtitle: data.profession || "",
          image: data.officePhoto || "",
          introduction: data.biography || "",
          ...heroCta(data, "Hubungi Saya"),
          imagePath: "officePhoto",
          titlePath: "headline",
          subtitlePath: "profession",
          introductionPath: "biography",
        }),
        section("about", "about", {
          title: "Tentang Saya",
          description: data.biography || "",
          titlePath: "",
          descriptionPath: "biography",
        }),
        section("skills", "skills", { items: list(data.skills) }),
        section("experience", "experience", { items: list(data.experiences) }),
        section("education", "education", { items: list(data.education) }),
        ...(list(data.projects).length ? [section("projects", "projects", { items: list(data.projects) })] : []),
        ...(list(data.gallery).length ? [section("gallery", "gallery", {
          title: data.galleryTitle || "Karya pilihan",
          images: list(data.gallery),
        })] : []),
        section("contact", "contact", { ...contact, contactName, social, mapsAddress, ...locationContent() }),
      )
      break

    case "digital-menu":
      sections.push(
        section("header", "header", { name: data.restaurantName || "Nama Restoran", namePath: "restaurantName", nav: [{label:"Menu",href:"products"},{label:"Kontak",href:"contact"}] }),
        section("hero", "hero", {
          title: data.restaurantName || "Nama Restoran",
          subtitle: data.tagline || "",
          introduction: data.introduction || "",
          image: images.hero || "",
          imagePath: "images.hero",
          ...heroCta(data, "Pesan Sekarang"),
          titlePath: "restaurantName",
          subtitlePath: "tagline",
          introductionPath: "introduction",
        }),
        section("products", "products", { mode: "menu", categories: list(data.categories) }),
        section("contact", "contact", { ...contact, contactName, social, mapsAddress, ...locationContent() }),
      )
      break

    case "product-catalog":
      sections.push(
        section("header", "header", { name: data.brandName || "Nama Brand", namePath: "brandName", nav: [{label:"Produk",href:"products"},{label:"Kontak",href:"contact"}] }),
        section("hero", "hero", {
          title: data.brandName || "Nama Brand",
          subtitle: data.tagline || "",
          introduction: data.introduction || "",
          image: images.hero || "",
          imagePath: "images.hero",
          ...heroCta(data, "Tanya Produk"),
          titlePath: "brandName",
          subtitlePath: "tagline",
          introductionPath: "introduction",
        }),
        ...(list(data.advantages).length ? [section("benefits", "benefits", { items: list(data.advantages) })] : []),
        section("products", "products", {
          mode: "catalog",
          categories: list(data.categories),
          items: list(data.products),
        }),
        section("contact", "contact", { ...contact, contactName, social, mapsAddress, ...locationContent() }),
      )
      break

    case "gallery-photo":
      sections.push(
        section("header", "header", {
          name: data.photographerName || "Studio Fotografi",
          profession: data.profession || "",
          logo: images.logo || "",
          namePath: "photographerName",
          logoPath: "images.logo",
          nav: [{ label: "Galeri", href: "gallery" }, { label: "Kontak", href: "contact" }],
        }),
        section("hero", "hero", {
          title: data.photographerName || "Studio Fotografi",
          subtitle: data.tagline || "",
          introduction: data.biography || "",
          image: images.hero || "",
          ...heroCta(data, "Lihat Karya"),
          imagePath: "images.hero",
          titlePath: "photographerName",
          subtitlePath: "tagline",
          introductionPath: "biography",
        }),
        ...(list(data.gallery).length ? [section("gallery", "gallery", {
          title: "Karya Fotografi",
          images: list(data.gallery),
        })] : []),
        section("contact", "contact", { ...contact, contactName, social, mapsAddress, ...locationContent() }),
      )
      break

    case "creative-portfolio":
      sections.push(
        section("header", "header", {
          name: data.creatorName || "Nama Kreator",
          profession: data.profession || "",
          logo: images.logo || "",
          photo: data.photo || "",
          namePath: "creatorName",
          logoPath: "images.logo",
          photoPath: "photo",
          nav: [{label:"Cerita",href:"about"},{label:"Keahlian",href:"skills"},{label:"Pengalaman",href:"experience"},{label:"Karya",href:"projects"},{label:"Kontak",href:"contact"}],
        }),
        section("hero", "hero", {
          title: data.creatorName || "Nama Kreator",
          subtitle: data.tagline || "",
          introduction: data.biography || "",
          image: images.hero || "",
          imagePath: "images.hero",
          ...heroCta(data, "Diskusi Proyek"),
          titlePath: "creatorName",
          subtitlePath: "tagline",
          introductionPath: "biography",
        }),
        section("about", "about", {
          title: data.studioStoryTitle || "Cara kami berkarya",
          description: data.studioStory || data.biography || "",
          titlePath: "studioStoryTitle",
          descriptionPath: "studioStory",
        }),
        ...(list(data.skills).length ? [section("skills", "skills", { items: list(data.skills) })] : []),
        ...(list(data.experiences).length ? [section("experience", "experience", { items: list(data.experiences) })] : []),
        section("projects", "projects", { items: list(data.projects) }),
        ...(list(data.gallery).length ? [section("gallery", "gallery", {
          title: data.galleryTitle || "Pilihan karya lainnya",
          images: list(data.gallery),
        })] : []),
        section("contact", "contact", { ...contact, contactName, social, mapsAddress, ...locationContent() }),
      )
      break
  }

  const hasSection = (type: UniversalSectionType) => sections.some((item) => item.type === type)
  // Optional shared components are available to every template. A template
  // decides its primary content structure; these sections appear only when
  // the owner has supplied the corresponding data.
  if (!hasSection("gallery") && list(data.gallery).length) {
    sections.push(section("gallery", "gallery", {
      title: typeof data.galleryTitle === "string" ? data.galleryTitle : "Galeri",
      images: list(data.gallery),
    }))
  }
  const videoUrl = data.youtubeUrl || video.url || data.videoUrl || data.embedVideoUrl
  if (!hasSection("video") && typeof videoUrl === "string" && videoUrl.trim()) {
    sections.push(section("video", "video", { url: videoUrl, title: data.videoTitle || video.title || "Video profil", description: data.videoDescription || video.description || "Lihat cerita dan proses di balik contoh website ini." }))
  }

  for (const item of sections) {
    if (item.type === "contact") {
      item.visible = featureOn("contact")
      if (!featureOn("social")) delete item.content.social
      if (!featureOn("whatsapp")) delete item.content.whatsapp
      if (useMasterVisuals && !masterDefinition.sharedComponents.contact.enabled) item.visible = false
      if (useMasterVisuals && !masterDefinition.sharedComponents.social.enabled) delete item.content.social
    } else if (item.type === "video") {
      item.visible = featureOn("video") && (!useMasterVisuals || masterDefinition.sharedComponents.video.enabled)
    }
  }

  if (useMasterVisuals) {
    const masterSections = new Map(masterDefinition.layout.sections.map((definition) => [definition.id, definition]))
    const sectionOrder = new Map(masterDefinition.layout.sectionOrder.map((id, index) => [id, index]))
    for (const item of sections) {
      const definition = masterSections.get(item.id)
      if (definition) {
        item.layout = definition.layout
        item.visible = item.visible && definition.enabled
      }
    }
    sections.sort((left, right) =>
      (sectionOrder.get(left.id) ?? Number.MAX_SAFE_INTEGER)
        - (sectionOrder.get(right.id) ?? Number.MAX_SAFE_INTEGER),
    )
  }

  const masterPalette = masterDefinition.theme.palette
  const masterTheme: UniversalTheme = {
    ...masterPalette,
    fontFamily: masterDefinition.theme.typography.body,
    backgroundImage: masterDefinition.theme.background.image,
    backgroundOverlay: masterDefinition.theme.background.overlay,
    backgroundSize: masterDefinition.theme.background.size,
    backgroundPosition: masterDefinition.theme.background.position,
    backgroundRepeat: masterDefinition.theme.background.repeat,
    themeVariant: masterDefinition.theme.defaultPreset,
  }

  return {
    version: 1,
    templateKey,
    themeKey: useMasterVisuals
      ? masterDefinition.theme.defaultPreset
      : typeof meta.themeKey === "string" ? meta.themeKey : "default",
    theme: useMasterVisuals ? { ...themeFrom(data), ...masterTheme } : themeFrom(data),
    sections,
    whatsappMarketing: {
      enabled: typeof features.whatsappMarketing === "boolean"
        ? features.whatsappMarketing
        : marketing.enabled !== false,
      phone: typeof marketing.phone === "string" ? marketing.phone : "",
      message: typeof marketing.message === "string" ? marketing.message : "",
    },
    imageFrames: record(meta.imageFrames) as unknown as Record<string, ImageFrameSettings>,
    textStyles: record(meta.textStyles) as unknown as Record<string, TextStyleSettings>,
    businessProfileLayout: isBusinessProfileLayout(meta.businessProfileLayout)
      ? meta.businessProfileLayout
      : "corporate-dark",
    masterDefinition: useMasterVisuals ? masterDefinition : undefined,
  }
}
