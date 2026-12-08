import type { CSSProperties, MouseEvent } from "react"
import type {
  UniversalDocument,
  UniversalSection,
  TextStyleSettings,
} from "@/lib/templates/universal"
import { getTemplateMaster } from "@/lib/templates/master"

type Props = {
  document: UniversalDocument
  editable?: boolean
  onSelectField?: (path: string, label: string, kind?: "text" | "image", styleKey?: string) => void
}

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function whatsappUrl(phone: string, message = ""): string {
  const digits = phone.replace(/\D/g, "")
  if (!digits) return ""
  const query = message.trim() ? `?text=${encodeURIComponent(message.trim())}` : ""
  return `https://wa.me/${digits}${query}`
}

function records(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (item): item is Record<string, unknown> =>
      item !== null && typeof item === "object" && !Array.isArray(item),
  )
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === "string" && !!item)
}

function formatPrice(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return ""
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value)
}

function SectionContent({ section, editable = false, onSelectField, imageFrames = {}, textStyles = {}, masterDefinition, templateKey }: { section: UniversalSection; editable?: boolean; onSelectField?: Props["onSelectField"]; imageFrames?: NonNullable<UniversalDocument["imageFrames"]>; textStyles?: NonNullable<UniversalDocument["textStyles"]>; masterDefinition?: UniversalDocument["masterDefinition"]; templateKey: UniversalDocument["templateKey"] }) {
  const logoBounds = masterDefinition?.media.logo
  const frame = (path: string, fit: "cover" | "contain" = "cover") => {
    const value = imageFrames[path] || { zoom: 1, x: 50, y: 50 }
    // Crop is applied inside a fixed, overflow-hidden frame. object-position
    // controls the focal point; scale controls zoom without moving the frame.
    return {
      objectFit: fit,
      objectPosition: `${Math.max(0, Math.min(100, value.x ?? 50))}% ${Math.max(0, Math.min(100, value.y ?? 50))}%`,
      transform: fit === "contain" ? "none" : `scale(${Math.max(1, Math.min(3, value.zoom || 1))})`,
      transformOrigin: "center center",
      filter: `brightness(${Math.max(50, Math.min(150, value.brightness ?? 100))}%) contrast(${Math.max(50, Math.min(150, value.contrast ?? 100))}%)`,
    } as const
  }
  const mediaFrame = (path: string) => {
    const normalizedPath = path.replace(/\.\d+/g, "[]")
    const definition = (masterDefinition??getTemplateMaster(templateKey)).media.images.find((item) => item.path === normalizedPath)
    const aspectRatio = imageFrames[path]?.aspectRatio || definition?.aspectRatio
    return aspectRatio && aspectRatio !== "auto" ? { aspectRatio: aspectRatio.replace(":", " / "), height: "auto" } : {}
  }
  const textStyle = (key: string): TextStyleSettings => textStyles[key] || {}
  const textStyleCss = (key: string): CSSProperties => {
    const value = textStyle(key)
    return {
      ...(value.fontFamily ? { fontFamily: value.fontFamily } : {}),
      ...(value.color ? { color: value.color } : {}),
      ...(typeof value.fontSize === "number" ? { fontSize: `${value.fontSize}px` } : {}),
      ...(typeof value.bold === "boolean" ? { fontWeight: value.bold ? 700 : 400 } : {}),
      ...(typeof value.italic === "boolean" ? { fontStyle: value.italic ? "italic" : "normal" } : {}),
      ...(value.textAlign ? { textAlign: value.textAlign } : {}),
    }
  }
  const edit = (
    path: string,
    label: string,
    kind: "text" | "image" = "text",
    baseClassName?: string,
    styleKey = `${section.id}:${path}`,
  ) => {
    const className = [
      baseClassName,
      "tpw-editable-target",
    ].filter(Boolean).join(" ")

    const styleAttributes = kind === "text" ? { style: textStyleCss(styleKey) } : {}
    return editable && onSelectField
      ? {
          onClick: (event: MouseEvent) => {
            event.stopPropagation()
            event.preventDefault()
            onSelectField(path, label, kind, styleKey)
          },
          ...(className ? { className } : {}),
          ...styleAttributes,
          title: `Klik untuk mengedit ${label}`,
        }
      : styleAttributes
  }
  const content = section.content

  switch (section.type) {
    case "header":
      return (
        <header id={`ue-section-${section.id}`} className="tpw-section-header" data-master-layout={section.layout} style={{ backgroundColor: "var(--tpw-header-background)", color: "var(--tpw-header-text)" }}>
          <div className="tpw-header-brand">
            {(!logoBounds || logoBounds.enabled) && text(content.logo) ? <span className="tpw-header-logo-frame" style={{ width: `min(22vw, ${logoBounds?.maxWidth ?? 88}px)`, height: `min(18vw, ${logoBounds?.maxHeight ?? 88}px)`, maxWidth: `${logoBounds?.maxWidth ?? 88}px`, maxHeight: `${logoBounds?.maxHeight ?? 88}px` }} {...edit(text(content.logoPath) || "images.logo", "Logo", "image")}><img className="tpw-header-logo" src={text(content.logo)} alt="Logo" style={{ ...frame(text(content.logoPath) || "images.logo", "contain"), maxWidth: `${logoBounds?.maxWidth ?? 88}px`, maxHeight: `${logoBounds?.maxHeight ?? 88}px` }} /></span> : editable && text(content.logoPath) ? <button type="button" className="tpw-logo-placeholder" {...edit(text(content.logoPath), "Logo", "image")}>＋ Logo</button> : null}
            {templateKey === "personal-cv" && (text(content.photo) ? <img className="tpw-cv-avatar" src={text(content.photo)} alt="Foto profil" style={{ ...frame(text(content.photoPath) || "photo"), width: 52, maxWidth: 52, height: "auto", borderRadius: 12, ...mediaFrame(text(content.photoPath) || "photo") }} {...edit(text(content.photoPath) || "photo", "Foto profil", "image", "tpw-cv-avatar")} /> : editable && text(content.photoPath) ? <button type="button" className="tpw-logo-placeholder" {...edit(text(content.photoPath), "Foto profil", "image")}>＋ Foto profil</button> : null)}
            <div>
              <strong {...edit(text(content.namePath) || "businessName", "Nama / Identitas")}>{text(content.name)}</strong>
              {text(content.profession) && <span {...edit("profession", "Profesi")}>{text(content.profession)}</span>}
            </div>
          </div>
          <nav className="tpw-header-nav" aria-label="Navigasi website">
            {records(content.nav).map((item, index) => (
              <a key={index} href={`#ue-section-${text(item.href)}`}>{text(item.label)}</a>
            ))}
          </nav>
        </header>
      )

    case "hero":
      if (templateKey === "digital-menu") {
        const heroImagePath = text(content.imagePath) || "images.hero"
        return (
          <section
            id={`ue-section-${section.id}`} className="tpw-section-hero tpw-coffee-hero" data-master-layout={section.layout}
          >
            {text(content.image) ? (
              <div className="tpw-coffee-hero-media" {...edit(heroImagePath, "Foto hero Kedai Sore", "image", "tpw-coffee-hero-media")}>
                <img src={text(content.image)} alt="Suasana Kedai Sore" style={frame(heroImagePath)} />
              </div>
            ) : editable ? (
              <button type="button" className="tpw-coffee-hero-placeholder" {...edit(heroImagePath, "Foto hero Kedai Sore", "image")}>＋ Pilih Foto Hero</button>
            ) : null}
            <div className="tpw-coffee-hero-overlay" />
            <div className="tpw-hero-copy">
              {text(content.eyebrow) && <p className="tpw-hero-eyebrow">{text(content.eyebrow)}</p>}
              <h1 {...edit(text(content.titlePath) || "restaurantName", "Nama kedai")}>{text(content.title)}</h1>
              {text(content.subtitle) && <h2 {...edit(text(content.subtitlePath) || "tagline", "Tagline")}>{text(content.subtitle)}</h2>}
              {text(content.introduction) && <p className="tpw-hero-intro" {...edit(text(content.introductionPath) || "introduction", "Pengantar menu")}>{text(content.introduction)}</p>}
              {text(content.ctaHref) && text(content.ctaLabel) && <a className="tpw-hero-cta" href={text(content.ctaHref)} {...edit(text(content.ctaLabelPath) || "ctaLabel", "Label CTA")}>{text(content.ctaLabel)} <span aria-hidden="true">↗</span></a>}
            </div>
          </section>
        )
      }
      return (
        <section
          id={`ue-section-${section.id}`} className="tpw-section-hero" data-master-layout={section.layout}
        >
          <div className="tpw-hero-copy">
            {text(content.eyebrow) && <p className="tpw-hero-eyebrow">{text(content.eyebrow)}</p>}
            <h1 {...edit(text(content.titlePath) || "headline", "Judul utama")}>{text(content.title)}</h1>
            {text(content.subtitle) && <h2 {...edit(text(content.subtitlePath) || "tagline", "Subjudul")}>{text(content.subtitle)}</h2>}
            {text(content.introduction) && <p className="tpw-hero-intro" {...edit(text(content.introductionPath) || "introduction", "Deskripsi utama")}>{text(content.introduction)}</p>}
            {text(content.ctaHref) && text(content.ctaLabel) && <a className="tpw-hero-cta" href={text(content.ctaHref)} {...edit(text(content.ctaLabelPath) || "ctaLabel", "Label CTA")}>{text(content.ctaLabel)} <span aria-hidden="true">↗</span></a>}
          </div>
          {text(content.image) ? (
            <span className={templateKey === "personal-cv" ? "tpw-hero-image-frame" : undefined} style={mediaFrame(text(content.imagePath) || "images.hero")} {...edit(text(content.imagePath) || "images.hero", "Foto utama", "image", "tpw-hero-image-frame")}><img className="tpw-hero-image tpw-editable-image" src={text(content.image)} alt="Foto utama" style={frame(text(content.imagePath) || "images.hero")} /></span>
          ) : editable && text(content.imagePath) ? (
            <button type="button" className="tpw-image-placeholder" {...edit(text(content.imagePath), "Foto utama", "image")}>＋ Tambahkan foto utama</button>
          ) : null}
        </section>
      )

    case "about":
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section tpw-about" data-master-layout={section.layout}>
          <h2 {...(text(content.titlePath) ? edit(text(content.titlePath), "Judul bagian") : {})}>{text(content.title) || "Tentang Kami"}</h2>
          <p {...edit(text(content.descriptionPath) || "about", "Deskripsi profil")}>{text(content.description)}</p>
        </section>
      )

    case "benefits":
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section tpw-benefits" data-master-layout={section.layout}>
          <h2>Keunggulan</h2>
          <div className="tpw-section-grid">
            {records(content.items).map((item, index) => (
              <article className="tpw-section-card" key={index}>
                <h3 {...edit(`advantages.${index}.title`, `Keunggulan ${index + 1}`)}>{text(item.title)}</h3>
                <p {...edit(`advantages.${index}.description`, `Deskripsi keunggulan ${index + 1}`)}>{text(item.description)}</p>
              </article>
            ))}
          </div>
        </section>
      )

    case "services":
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section" data-master-layout={section.layout}>
          <h2>Layanan</h2>
          <div className="tpw-section-grid">
            {records(content.items).map((item, index) => (
              <article key={index} className="tpw-section-card">
                {text(item.image) && <div className="tpw-service-image-frame" style={mediaFrame(`services.${index}.image`)}><img src={text(item.image)} alt={text(item.title)} style={frame(`services.${index}.image`)} {...edit(`services.${index}.image`, `Foto layanan ${index + 1}`, "image")} /></div>}
                {editable && !text(item.image) && <button type="button" className="tpw-card-image-placeholder" {...edit(`services.${index}.image`, `Foto layanan ${index + 1}`, "image")}>＋ Foto layanan</button>}
                <h3 {...edit(`services.${index}.title`, `Nama layanan ${index + 1}`)}>{text(item.title)}</h3>
                {text(item.description) && <p {...edit(`services.${index}.description`, `Deskripsi layanan ${index + 1}`)}>{text(item.description)}</p>}
              </article>
            ))}
          </div>
        </section>
      )

    case "products":
      return (
        <section id={`ue-section-${section.id}`} className={`tpw-section${content.mode === "menu" ? " tpw-menu-section" : ""}`} data-master-layout={section.layout}>
          <h2>{content.mode === "menu" ? "Menu Kami" : "Produk Kami"}</h2>
          <div className="tpw-section-grid">
            {records(content.items).map((item, index) => (
              <article key={index} className="tpw-section-card">
                {text(item.image) ? <div className="tpw-product-image-frame" style={mediaFrame(`products.${index}.image`)}><img src={text(item.image)} alt={text(item.name)} loading="lazy" style={frame(`products.${index}.image`)} {...edit(`products.${index}.image`, `Foto produk ${index + 1}`, "image")} /></div> : editable ? <button type="button" className="tpw-card-image-placeholder" {...edit(`products.${index}.image`, `Foto produk ${index + 1}`, "image")}>＋ Foto produk</button> : null}
                {item.featured === true && <span className="tpw-featured-label">Rekomendasi</span>}
                <h3 {...edit(`products.${index}.name`, `Nama produk ${index + 1}`)}>{text(item.name)}</h3>
                {text(item.category) && <p className="tpw-product-category" {...edit(`products.${index}.category`, `Kategori produk ${index + 1}`)}>{text(item.category)}</p>}
                {text(item.description) && <p {...edit(`products.${index}.description`, `Deskripsi produk ${index + 1}`)}>{text(item.description)}</p>}
                {formatPrice(item.price) && <strong {...edit(`products.${index}.price`, `Harga produk ${index + 1}`)}>{formatPrice(item.price)}</strong>}
              </article>
            ))}
            {records(content.categories).map((category, index) => (
              <article key={`category-${index}`} className="tpw-section-card tpw-menu-category">
                <h3 {...edit(`categories.${index}.name`, `Kategori ${index + 1}`)}>{text(category.name)}</h3>
                <div className="tpw-menu-category-items">
                  {records(category.items).map((item, itemIndex) => (
                    <article className="tpw-menu-item" key={itemIndex}>
                      {text(item.image) ? (
                        <div className="tpw-menu-thumb" style={mediaFrame(`categories.${index}.items.${itemIndex}.image`)}>
                          <img src={text(item.image)} alt={text(item.name)} loading="lazy" style={frame(`categories.${index}.items.${itemIndex}.image`)} {...edit(`categories.${index}.items.${itemIndex}.image`, `Foto menu ${itemIndex + 1}`, "image")} />
                        </div>
                      ) : editable ? (
                        <button type="button" className="tpw-menu-thumb tpw-menu-thumb-placeholder" {...edit(`categories.${index}.items.${itemIndex}.image`, `Foto menu ${itemIndex + 1}`, "image")}>＋ Foto</button>
                      ) : null}
                      <div className="tpw-menu-item-info">
                        <div className="tpw-menu-title-row">
                          <strong {...edit(`categories.${index}.items.${itemIndex}.name`, `Nama menu ${itemIndex + 1}`)}>{text(item.name)}</strong>
                          {formatPrice(item.price) && <span className="tpw-menu-price" {...edit(`categories.${index}.items.${itemIndex}.price`, `Harga menu ${itemIndex + 1}`)}>{formatPrice(item.price)}</span>}
                        </div>
                        {item.featured === true && <span className="tpw-menu-favorite">Favorit</span>}
                        {text(item.description) && <p {...edit(`categories.${index}.items.${itemIndex}.description`, `Deskripsi menu ${itemIndex + 1}`)}>{text(item.description)}</p>}
                      </div>
                    </article>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      )

    case "skills":
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section">
          <h2>Keahlian</h2>
          <div className="tpw-section-grid">
            {strings(content.items).map((item, index) => (
              <span key={index} className="tpw-section-card" {...edit(`skills.${index}`, `Keahlian ${index + 1}`)}>{item}</span>
            ))}
          </div>
        </section>
      )

    case "experience":
    case "education":
    case "projects": {
      const title = {
        experience: "Pengalaman",
        education: "Pendidikan",
        projects: "Karya & Proyek",
      }[section.type]

      return (
        <section id={`ue-section-${section.id}`} className="tpw-section" data-master-layout={section.layout}>
          <h2>{title}</h2>
          <div className="tpw-section-grid">
            {records(content.items).map((item, index) => (
              <article key={index} className="tpw-section-card">
                {text(item.image) ? <img src={text(item.image)} alt={text(item.title) || text(item.position) || text(item.institution)} loading="lazy" style={{ ...frame(`${section.type}.${index}.image`), ...mediaFrame(`${section.type}.${index}.image`) }} {...edit(`${section.type}.${index}.image`, `Foto ${title.toLowerCase()} ${index + 1}`, "image")} /> : editable && section.type === "projects" ? <button type="button" className="tpw-card-image-placeholder" {...edit(`projects.${index}.image`, `Foto proyek ${index + 1}`, "image")}>＋ Foto proyek</button> : null}
                <h3 {...(section.type === "projects" ? edit(`projects.${index}.title`, `Judul proyek ${index + 1}`) : section.type === "experience" ? edit(`experiences.${index}.position`, `Posisi pengalaman ${index + 1}`) : section.type === "education" ? edit(`education.${index}.institution`, `Institusi pendidikan ${index + 1}`) : {})}>{text(item.title) || text(item.position) || text(item.institution)}</h3>
                {text(item.category) && <p {...(section.type === "projects" ? edit(`projects.${index}.category`, `Kategori proyek ${index + 1}`) : {})}>{text(item.category)}</p>}
                {text(item.company) && <p {...edit(`experiences.${index}.company`, `Perusahaan pengalaman ${index + 1}`)}>{text(item.company)}</p>}
                {text(item.degree) && <p {...edit(`education.${index}.degree`, `Jenjang pendidikan ${index + 1}`)}>{text(item.degree)}</p>}
                {text(item.description) && <p {...(section.type === "projects" ? edit(`projects.${index}.description`, `Deskripsi proyek ${index + 1}`) : section.type === "experience" ? edit(`experiences.${index}.description`, `Deskripsi pengalaman ${index + 1}`) : {})}>{text(item.description)}</p>}
                {text(item.period) && <small {...(section.type === "experience" ? edit(`experiences.${index}.period`, `Periode pengalaman ${index + 1}`) : section.type === "education" ? edit(`education.${index}.period`, `Periode pendidikan ${index + 1}`) : {})}>{text(item.period)}</small>}
              </article>
            ))}
          </div>
        </section>
      )
    }

    case "gallery":
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section tpw-gallery-section" data-master-layout={section.layout}>
          <h2 {...edit("galleryTitle", "Judul galeri")}>{text(content.title) || "Galeri"}</h2>
          <div className="tpw-gallery-grid">
            {strings(content.images).map((image, index) => (
              <figure key={index} style={mediaFrame(`gallery.${index}`)}>
                <img src={image} alt={`Galeri ${index + 1}`} loading="lazy" style={frame(`gallery.${index}`)} {...edit(`gallery.${index}`, `Foto galeri ${index + 1}`, "image")} />
              </figure>
            ))}
          </div>
        </section>
      )

    case "contact": {
      const social = content.social && typeof content.social === "object" && !Array.isArray(content.social)
        ? content.social as Record<string, unknown> : {}
      const contactName = text(content.contactName) || text(content.name)
      const whatsapp = text(content.whatsapp)
      const address = text(content.mapsAddress) || text(content.address)
      const mapsEmbedUrl = text(content.mapsEmbedUrl)
      const socialPlatforms = [
        ["facebook", "Facebook", "f"],
        ["instagram", "Instagram", "◎"],
        ["youtube", "YouTube", "▶"],
        ["tiktok", "TikTok", "♪"],
        ["linkedin", "LinkedIn", "in"],
        ["website", "Website", "↗"],
        ["behance", "Behance", "Be"],
        ["dribbble", "Dribbble", "Dr"],
      ] as const
      const masterSocialPlatforms = masterDefinition?.sharedComponents.social.platforms
      const visibleSocialPlatforms = masterSocialPlatforms
        ? socialPlatforms.filter(([key]) => masterSocialPlatforms.includes(key))
        : socialPlatforms
      const email = text(content.email).trim()
      const phone = text(content.phone).trim()
      const website = text(content.website).trim()
      const websiteHref = website
        ? /^https?:\/\//i.test(website) ? website : `https://${website}`
        : ""
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section tpw-contact-group" data-master-layout={section.layout}>
          <h2>Contact</h2>
          <div className="tpw-contact-layout">
            <div className="tpw-contact-details">
              {contactName && <p className="tpw-contact-name" {...edit("contact.name", "Nama kontak")}>{contactName}</p>}
              {whatsapp && whatsappUrl(whatsapp, text(content.whatsappMessage)) && <p className="tpw-contact-line"><strong>WhatsApp</strong><a className="tpw-contact-whatsapp" href={whatsappUrl(whatsapp, text(content.whatsappMessage))} target="_blank" rel="noreferrer" {...edit("contact.whatsapp", "WhatsApp")}>Chat via WhatsApp</a></p>}
              {email && <p className="tpw-contact-line"><strong>Email</strong><a href={`mailto:${email}`} {...edit("contact.email", "Email")}>{email}</a></p>}
              {phone && <p className="tpw-contact-line"><strong>Telepon</strong><a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} {...edit("contact.phone", "Telepon")}>{phone}</a></p>}
              {websiteHref && <p className="tpw-contact-line"><strong>Website</strong><a href={websiteHref} target="_blank" rel="noreferrer" {...edit("contact.website", "Website")}>{website}</a></p>}
              {address && <p className="tpw-contact-line"><strong>Alamat</strong><span {...edit("contact.address", "Alamat")}>{address}</span></p>}
              {text(content.googleMapsUrl) && <a href={text(content.googleMapsUrl)} target="_blank" rel="noreferrer" {...edit("location.googleMapsUrl", "Link Google Maps")}>Lihat lokasi di Google Maps</a>}
              <nav className="tpw-social-icons" aria-label="Social media">
                {visibleSocialPlatforms.map(([key, label, icon]) => {
                  const url = text(social[key]).trim()
                  if (!url) return null
                  const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
                  return <a key={key} className={`tpw-social-icon tpw-social-${key}`} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} {...edit(`social.${key}`, `${label} URL`)}><span aria-hidden="true">{icon}</span></a>
                })}
              </nav>
            </div>
            <div className="tpw-contact-map">
              {mapsEmbedUrl && <iframe src={mapsEmbedUrl} title={`Google Maps: ${address || contactName}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />}
            </div>
          </div>
        </section>
      )
    }

    case "location": {
      const mapUrl = text(content.googleMapsUrl) || text(content.mapUrl)
      const embedUrl = text(content.embedUrl)
      return (
        <section id={`ue-section-${section.id}`} className="tpw-section tpw-location" data-master-layout={section.layout}>
          <h2>Lokasi</h2>
          {text(content.areaName) && <p>{text(content.areaName)}</p>}
          {embedUrl.startsWith("https://www.google.com/maps/embed") && <div className="tpw-map-frame"><iframe src={embedUrl} title="Peta lokasi" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen /></div>}
          {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer">Lihat lokasi di Google Maps</a>}
        </section>
      )
    }

    case "video": {
      const rawUrl = text(content.url).trim()
      const youtubeId = rawUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/))([A-Za-z0-9_-]{6,})/)?.[1]
      const vimeoId = rawUrl.match(/vimeo\.com\/(?:video\/)?([0-9]{6,})/)?.[1]
      let playlistId = ""
      try { playlistId = new URL(rawUrl).searchParams.get("list") || "" } catch { playlistId = "" }
      const playlistQuery = playlistId ? `?list=${encodeURIComponent(playlistId)}` : ""
      const embedUrl = youtubeId ? `https://www.youtube-nocookie.com/embed/${youtubeId}${playlistQuery}`
        : vimeoId ? `https://player.vimeo.com/video/${vimeoId}` : ""
      if (!embedUrl) return null
      return <section id={`ue-section-${section.id}`} className="tpw-section tpw-video" data-master-layout={section.layout}><div className="tpw-video-copy"><h2 {...edit("video.title", "Judul video")}>{text(content.title) || "Video"}</h2>{text(content.description) && <p {...edit("video.description", "Deskripsi video")}>{text(content.description)}</p>}</div><div className="tpw-video-frame"><iframe src={embedUrl} title={text(content.title) || "Video YouTube"} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen /></div></section>
    }

    default:
      return null
  }
}

export default function UniversalRenderer({ document, editable = false, onSelectField }: Props) {
  const theme = document.theme
  const themeKey = document.themeKey
  const backgroundCrop = document.imageFrames?.["theme.backgroundImage"]
  const logoBounds = document.masterDefinition?.media.logo
  const style = {
    "--tpw-primary": theme.primary || "#173f35",
    "--tpw-accent": theme.accent || "#d4a96a",
    "--tpw-background": theme.background || "#ffffff",
    "--tpw-text": theme.text || "#263247",
    "--tpw-header-background": theme.headerBackground || theme.primary || "#173f35",
    "--tpw-header-text": theme.headerText || "#ffffff",
    "--tpw-card-background": theme.cardBackground || "#ffffff",
    "--tpw-footer-background": theme.footerBackground || "transparent",
    "--tpw-hero-overlay": theme.backgroundOverlay || "rgba(20, 30, 25, .58)",
    "--tpw-page-image": theme.backgroundImage ? `url("${theme.backgroundImage}")` : "none",
    "--tpw-page-overlay": "transparent",
    "--tpw-page-bg-size": backgroundCrop && backgroundCrop.zoom > 1
      ? `${Math.max(1, Math.min(3, backgroundCrop.zoom)) * 100}%`
      : theme.backgroundSize || "cover",
    "--tpw-page-bg-position": backgroundCrop
      ? `${backgroundCrop.x ?? 50}% ${backgroundCrop.y ?? 50}%`
      : theme.backgroundPosition || "center",
    "--tpw-page-bg-repeat": theme.backgroundRepeat || "no-repeat",
    "--tpw-logo-max-width": `${logoBounds?.maxWidth ?? 88}px`,
    "--tpw-logo-max-height": `${logoBounds?.maxHeight ?? 88}px`,
    fontFamily: theme.fontFamily || "Arial, sans-serif",
    fontStyle: theme.fontStyle === "italic" ? "italic" : "normal",
    fontWeight: theme.fontStyle === "bold" ? 700 : 400,
  } as CSSProperties

  return (
    <main className="tpw-universal-site" data-theme={theme.themeVariant || themeKey} data-theme-state={themeKey} data-template={document.masterDefinition ? undefined : document.templateKey} data-template-key={document.templateKey} data-master-template={document.masterDefinition ? document.templateKey : undefined} data-master-hero={document.masterDefinition?.layout.hero} data-business-layout={document.businessProfileLayout} data-editor-preview={editable ? "true" : undefined} style={style}>
      {document.sections.filter((section) => section.visible).map((section) => (
        <SectionContent key={section.id} section={section} editable={editable} onSelectField={onSelectField} imageFrames={document.imageFrames} textStyles={document.textStyles} masterDefinition={document.masterDefinition} templateKey={document.templateKey} />
      ))}
      {document.whatsappMarketing.enabled && whatsappUrl(document.whatsappMarketing.phone) && <a className="tpw-marketing-whatsapp" href={whatsappUrl(document.whatsappMarketing.phone, document.whatsappMarketing.message)} target="_blank" rel="noreferrer" aria-label="Hubungi kami melalui WhatsApp">
        <span aria-hidden="true">WA</span> WhatsApp
      </a>}
      <footer className="tpw-universal-footer">Powered by TPW-LP</footer>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;700&family=Lato:wght@400;700&family=Merriweather:wght@400;700&family=Nunito:wght@400;700&family=Playfair+Display:wght@400;700&family=Poppins:wght@400;700&family=Quicksand:wght@400;700&family=Oswald:wght@400;700&display=swap');
        .tpw-universal-site .tpw-editable-target{cursor:text;outline:2px dashed transparent;outline-offset:4px;border-radius:3px;transition:outline-color .15s}.tpw-universal-site .tpw-editable-target:hover{outline-color:#8bba72}.tpw-universal-site .tpw-logo-placeholder{width:48px;height:48px;border:1px dashed #a8c58d;border-radius:50%;background:#ffffff18;color:inherit;font-size:10px;cursor:pointer}.tpw-universal-site .tpw-image-placeholder{min-width:220px;min-height:260px;border:2px dashed #a8c58d;border-radius:18px;background:#ffffff18;color:inherit;font:inherit;cursor:pointer}.tpw-universal-site .tpw-editable-image{cursor:pointer;outline:2px dashed transparent;outline-offset:5px}.tpw-universal-site .tpw-editable-image:hover{outline-color:#8bba72}
        .tpw-universal-site{position:relative;isolation:isolate;min-height:100vh;color:var(--tpw-text);background-color:var(--tpw-background);background-image:var(--tpw-page-image);background-size:var(--tpw-page-bg-size);background-position:var(--tpw-page-bg-position);background-repeat:var(--tpw-page-bg-repeat);background-attachment:fixed;overflow:hidden;overflow-wrap:anywhere}
        .tpw-universal-site:before{content:"";position:absolute;z-index:0;inset:0;background:var(--tpw-page-overlay);pointer-events:none}
        .tpw-universal-site>*{position:relative;z-index:1}
        .tpw-universal-site .tpw-section{background:color-mix(in srgb,var(--tpw-background) 88%,transparent);backdrop-filter:saturate(1.05)}
        .tpw-universal-site .tpw-section-header{padding:18px 6%;display:flex;align-items:center;justify-content:space-between;color:#fff;background:var(--tpw-primary)}
          .tpw-universal-site .tpw-cv-avatar{display:block;width:52px;height:auto;max-width:52px;max-height:none;flex:0 0 auto;object-fit:cover;object-position:center}
        .tpw-universal-site .tpw-header-nav{display:flex;align-items:center;gap:clamp(13px,2vw,28px);font-size:13px}.tpw-universal-site .tpw-header-nav a{color:inherit;text-decoration:none;opacity:.9}.tpw-universal-site .tpw-header-nav a:hover{color:var(--tpw-accent);opacity:1}
        .tpw-universal-site .tpw-header-brand{display:flex;align-items:center;gap:12px}
        .tpw-universal-site .tpw-header-brand span{display:block;margin-top:4px;opacity:.82;font-size:13px}
        .tpw-universal-site .tpw-header-logo,.tpw-universal-site .tpw-header-avatar{width:48px;height:48px;object-fit:cover;border-radius:50%}
        .tpw-universal-site .tpw-section-hero{position:relative;isolation:isolate;min-height:390px;padding:76px 7%;display:flex;align-items:center;justify-content:center;gap:34px;text-align:center;color:#fff;background:linear-gradient(135deg,var(--tpw-primary),#252b35);background-position:center;background-size:cover}
        .tpw-universal-site .tpw-hero-copy{max-width:760px;position:relative;z-index:1}
        .tpw-universal-site .tpw-hero-eyebrow{font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:var(--tpw-accent)}
        .tpw-universal-site .tpw-section-hero h1{font-size:clamp(32px,5vw,58px);line-height:1.08;margin:0 0 12px}
        .tpw-universal-site .tpw-section-hero h2{color:var(--tpw-accent);font-size:clamp(18px,3vw,25px);font-weight:500}
        .tpw-universal-site .tpw-hero-intro{max-width:720px;margin:20px auto 0;line-height:1.8}
        .tpw-universal-site .tpw-hero-cta{display:inline-flex;align-items:center;gap:12px;margin-top:24px;padding:12px 17px;border:1px solid var(--tpw-accent);background:var(--tpw-accent);color:var(--tpw-header-background);font-size:12px;font-weight:700;text-decoration:none}
        .tpw-universal-site .tpw-hero-cta:hover{filter:brightness(1.06)}
        .tpw-universal-site .tpw-hero-image{position:relative;z-index:1;width:min(38%,420px);max-height:390px;object-fit:cover;border-radius:18px;box-shadow:0 22px 60px #0005}
        .tpw-universal-site .tpw-section{padding:48px 7%;max-width:1180px;margin:auto}
        .tpw-universal-site .tpw-section h2{color:var(--tpw-primary);border-bottom:2px solid var(--tpw-accent);padding-bottom:12px;margin-top:0}
        .tpw-universal-site .tpw-section p{line-height:1.8;white-space:pre-wrap}
        .tpw-universal-site .tpw-section-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:18px}
        .tpw-universal-site .tpw-section-card{display:block;padding:20px;border:1px solid color-mix(in srgb,var(--tpw-primary) 15%,transparent);border-radius:12px;background:rgba(255,255,255,.82)}
        .tpw-universal-site .tpw-section-card h3{color:var(--tpw-primary)}
        .tpw-universal-site .tpw-product-category{display:inline-block;margin:2px 0;padding:4px 8px;border-radius:4px;background:color-mix(in srgb,var(--tpw-accent) 25%,transparent);font-size:11px;font-weight:700}
        .tpw-universal-site .tpw-featured-label{display:inline-block;margin:4px 6px 4px 0;padding:4px 8px;border-radius:999px;background:var(--tpw-accent);color:var(--tpw-header-background);font-size:10px;font-weight:700}
        .tpw-universal-site .tpw-section-card img{width:100%;max-height:280px;object-fit:cover;border-radius:10px}
        .tpw-universal-site .tpw-menu-item{padding:12px 0;border-bottom:1px solid #e5e7eb}
        .tpw-universal-site .tpw-gallery-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}
        .tpw-universal-site .tpw-gallery-grid figure{margin:0;overflow:hidden;border-radius:14px;background:#eee}
        .tpw-universal-site .tpw-gallery-grid img{display:block;width:100%;height:280px;object-fit:cover;transition:transform .35s ease}
        .tpw-universal-site .tpw-gallery-grid figure:hover img{transform:scale(1.035)}
        .tpw-universal-site .tpw-contact{background:color-mix(in srgb,var(--tpw-primary) 6%,transparent)}
        .tpw-universal-site .tpw-contact-whatsapp{display:inline-flex;align-items:center;padding:9px 13px;border-radius:7px;background:var(--tpw-primary);color:var(--tpw-header-text);font-weight:700;text-decoration:none}
        .tpw-universal-site .tpw-contact-layout{display:grid;grid-template-columns:minmax(240px,.8fr) minmax(0,1.2fr);gap:clamp(22px,4vw,48px);align-items:stretch}
        .tpw-universal-site .tpw-contact-details{display:flex;flex-direction:column;justify-content:center;gap:12px;min-width:0}
        .tpw-universal-site .tpw-contact-name{font-size:20px;font-weight:700;margin:0}
        .tpw-universal-site .tpw-contact-line{display:grid;gap:5px;margin:0}
        .tpw-universal-site .tpw-contact-line strong{font-size:11px;text-transform:uppercase;letter-spacing:.08em;opacity:.72}
        .tpw-universal-site .tpw-contact-map{position:relative;width:100%;min-width:0;min-height:300px;aspect-ratio:16/10;overflow:hidden;border-radius:10px;background:color-mix(in srgb,var(--tpw-primary) 14%,var(--tpw-background))}
        .tpw-universal-site .tpw-contact-map iframe{position:absolute;inset:0;width:100%;height:100%;max-width:100%;border:0}
        .tpw-universal-site .tpw-social-icons{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}
        .tpw-universal-site .tpw-social-icon{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;color:#fff;text-decoration:none;transition:transform .15s ease,filter .15s ease}
        .tpw-universal-site .tpw-social-icon:hover{transform:translateY(-2px);filter:brightness(1.08)}
        .tpw-universal-site .tpw-social-icon span{font-size:16px;font-weight:800;line-height:1}
        .tpw-universal-site .tpw-social-facebook{background:#0866ff}.tpw-universal-site .tpw-social-instagram{background:linear-gradient(135deg,#7b35c8,#e1306c,#f77737)}
        .tpw-universal-site .tpw-social-youtube{background:#ff0033}.tpw-universal-site .tpw-social-tiktok{background:#111}.tpw-universal-site .tpw-social-linkedin{background:#0a66c2}.tpw-universal-site .tpw-social-website{background:#465b47}.tpw-universal-site .tpw-social-behance{background:#1769ff}.tpw-universal-site .tpw-social-dribbble{background:#ea4c89}
        .tpw-universal-site .tpw-primary-social{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:7px 12px;border:1px solid color-mix(in srgb,var(--tpw-accent) 55%,transparent);border-radius:7px;color:var(--tpw-primary);text-decoration:none}
        .tpw-universal-site .tpw-primary-social span{display:grid;place-items:center;min-width:22px;height:22px;border-radius:50%;background:var(--tpw-primary);color:var(--tpw-header-text);font-size:12px;font-weight:700}
        .tpw-universal-site .tpw-marketing-whatsapp{position:fixed;z-index:2147483000;right:clamp(16px,4vw,36px);bottom:calc(18px + env(safe-area-inset-bottom));display:flex;align-items:center;gap:9px;min-height:48px;padding:0 17px;border-radius:999px;background:#128c7e;color:#fff;box-shadow:0 8px 26px #0005;font-size:14px;font-weight:700;text-decoration:none}
        .tpw-universal-site .tpw-marketing-whatsapp span{display:grid;place-items:center;width:25px;height:25px;border:1px solid #ffffff99;border-radius:50%;font-size:9px}
        .tpw-universal-site[data-editor-preview="true"] .tpw-marketing-whatsapp{z-index:90}
        .tpw-universal-site .tpw-universal-footer{padding:24px;text-align:center;font-size:12px;opacity:.65}
        /* Botanical Fresh */
        .tpw-universal-site[data-theme="botanical"]{font-family:Georgia,serif}
        .tpw-universal-site[data-theme="botanical"] .tpw-section-hero{background-image:radial-gradient(circle at 85% 15%,#d8b66a55,transparent 32%),linear-gradient(120deg,var(--tpw-primary),#426d4f)}
        .tpw-universal-site[data-theme="botanical"] .tpw-section-header{border-bottom:4px solid var(--tpw-accent)}
        .tpw-universal-site[data-theme="botanical"] .tpw-section-card{border-radius:4px 18px 4px 18px}
        /* Modern Editorial */
        .tpw-universal-site[data-theme="editorial"]{font-family:Georgia,serif}
        .tpw-universal-site[data-theme="editorial"] .tpw-section-hero{justify-content:flex-start;text-align:left;background-image:linear-gradient(115deg,#172233,var(--tpw-primary))}
        .tpw-universal-site[data-theme="editorial"] .tpw-section-hero h1{font-weight:500;letter-spacing:-.045em}
        .tpw-universal-site[data-theme="editorial"] .tpw-section h2{border-bottom:1px solid var(--tpw-accent);letter-spacing:.04em}
        .tpw-universal-site[data-theme="editorial"] .tpw-section-card{border:0;border-top:2px solid var(--tpw-accent);border-radius:0;background:transparent}
        /* Warm Coffeehouse */
        .tpw-universal-site[data-theme="coffeehouse"]{font-family:Georgia,serif}
        .tpw-universal-site[data-theme="coffeehouse"] .tpw-section-hero{background-image:radial-gradient(ellipse at 75% 25%,#d7a66a55,transparent 38%),linear-gradient(120deg,#241711,var(--tpw-primary))}
        .tpw-universal-site[data-theme="coffeehouse"] .tpw-section-header{background:#241711}
        .tpw-universal-site[data-theme="coffeehouse"] .tpw-section-card{background:#fffaf4;border-color:#e5d4c1;border-radius:18px}
        /* Clean Showcase */
        .tpw-universal-site[data-theme="showcase"]{font-family:Arial,sans-serif}
        .tpw-universal-site[data-theme="showcase"] .tpw-section-hero{min-height:320px;text-align:left;justify-content:space-between;background-image:linear-gradient(120deg,#f1f5f5,var(--tpw-primary));color:#fff}
        .tpw-universal-site[data-theme="showcase"] .tpw-section-card{border-radius:8px;box-shadow:0 8px 28px #172b3510}
        .tpw-universal-site[data-theme="showcase"] .tpw-gallery-grid img{height:240px}
        /* Adventure Field */
        .tpw-universal-site[data-theme="expedition"]{font-family:Arial,sans-serif}
        .tpw-universal-site[data-theme="expedition"] .tpw-section-header{background:#26372d}
        .tpw-universal-site[data-theme="expedition"] .tpw-section-hero{min-height:470px;text-align:left;justify-content:space-between;background-image:linear-gradient(110deg,#1c3029dd,#465b47aa),radial-gradient(circle at 15% 80%,#d68a4544,transparent 40%)}
        .tpw-universal-site[data-theme="expedition"] .tpw-section-hero h1{text-transform:uppercase;letter-spacing:-.035em}
        .tpw-universal-site[data-theme="expedition"] .tpw-section-hero h2{color:#e99a52}
        .tpw-universal-site[data-theme="expedition"] .tpw-section-card{background:#f7f6ef;border-radius:3px 14px 3px 14px}
        .tpw-universal-site[data-theme="expedition"] .tpw-gallery-grid img{height:320px}
        .tpw-universal-site .tpw-section-card{background:var(--tpw-card-background)}
        .tpw-universal-site .tpw-universal-footer{background:var(--tpw-footer-background)}
        .tpw-universal-site .tpw-map-frame,.tpw-universal-site .tpw-video-frame{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:14px;background:#111;margin:18px 0}
        .tpw-universal-site .tpw-map-frame iframe,.tpw-universal-site .tpw-video-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
        .tpw-universal-site .tpw-video-copy{max-width:760px;margin:0 auto;text-align:center}.tpw-universal-site .tpw-video-copy p{margin:0 auto 18px;max-width:640px}
        /* THEME TEMPLATE: composition and content hierarchy */
        .tpw-universal-site[data-template="business-profile"] .tpw-section-hero{min-height:430px;justify-content:space-between;text-align:left;padding-left:8%;padding-right:8%}
        .tpw-universal-site[data-template="business-profile"] .tpw-hero-copy{max-width:58%}
        .tpw-universal-site[data-template="business-profile"] .tpw-hero-image{width:34%;aspect-ratio:4/5;max-height:360px;border-radius:48% 48% 14px 14px}
        .tpw-universal-site[data-template="business-profile"] .tpw-about{max-width:900px;text-align:center;padding-top:68px;padding-bottom:68px}
        .tpw-universal-site[data-template="business-profile"] .tpw-gallery-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-header{padding:22px 8%;background:transparent;color:var(--tpw-text);border-bottom:1px solid color-mix(in srgb,var(--tpw-primary) 20%,transparent)}
        .tpw-universal-site[data-template="personal-cv"] .tpw-header-logo,.tpw-universal-site[data-template="personal-cv"] .tpw-header-avatar{width:52px;height:52px;max-width:52px;max-height:52px;border-radius:12px;object-fit:contain;object-position:center}
        .tpw-universal-site[data-template="personal-cv"][data-master-template] .tpw-header-avatar{width:52px!important;height:52px!important;max-width:52px!important;max-height:52px!important;border-radius:12px!important;object-fit:contain!important}
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-hero{min-height:350px;justify-content:flex-start;text-align:left;padding:58px 10%;background:transparent;color:var(--tpw-text)}
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-hero h1{font-size:clamp(38px,6vw,76px);max-width:760px}
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-hero h2{color:var(--tpw-primary)}
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-card{border:0;border-left:3px solid var(--tpw-accent);border-radius:0;background:transparent}
        .tpw-universal-site[data-template="digital-menu"] .tpw-section-header{justify-content:center;text-align:center;background:var(--tpw-primary);padding:24px}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero{position:relative!important;isolation:isolate!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;min-height:640px!important;height:640px!important;padding:64px 7%!important;text-align:center!important;overflow:hidden!important;background:#2a1710!important;color:#fffaf2!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero-media,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero-media{position:absolute!important;z-index:0!important;inset:0!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;overflow:hidden!important;border-radius:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero-media img,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero-media img{display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;object-position:center!important;transform-origin:center!important;border-radius:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero-overlay,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero-overlay{position:absolute!important;z-index:1!important;inset:0!important;background:linear-gradient(180deg,rgba(24,13,8,.35) 0%,rgba(24,13,8,.68) 100%),linear-gradient(90deg,rgba(32,18,11,.34),rgba(32,18,11,.12),rgba(32,18,11,.34))!important;pointer-events:none!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero .tpw-hero-copy,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero .tpw-hero-copy{position:relative!important;z-index:2!important;width:min(760px,86%)!important;max-width:760px!important;min-width:0!important;margin:0 auto!important;text-align:center!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero h1,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero h1{font-family:Georgia,serif;font-size:clamp(44px,6vw,72px);line-height:1.02;margin:0 0 16px;color:#fffaf2;text-shadow:0 3px 18px rgba(25,13,8,.55)}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero h2,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero h2{color:#e2bd78;font-family:Georgia,serif;font-size:clamp(20px,3vw,30px);margin:0;text-shadow:0 2px 12px rgba(25,13,8,.48)}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero .tpw-hero-intro,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero .tpw-hero-intro{max-width:620px!important;margin:18px auto 0!important;color:#fff7e8!important;line-height:1.65!important;text-shadow:0 2px 12px rgba(25,13,8,.55)!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero .tpw-hero-cta,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero .tpw-hero-cta{margin-top:28px!important;border-color:#d6ad67!important;background:#d6ad67!important;color:#26150d!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero-placeholder,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero-placeholder{position:absolute!important;z-index:2!important;inset:0!important;width:100%!important;height:100%!important;border:0!important;background:#2a1710!important;color:#fff!important}
        @media(max-width:650px){
          .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero{min-height:560px!important;height:560px!important;padding:48px 6%!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero .tpw-hero-copy,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero .tpw-hero-copy{width:100%!important;max-width:100%!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero h1,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero h1{font-size:clamp(38px,12vw,54px)!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-coffee-hero h2,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-coffee-hero h2{font-size:20px!important}
        }
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-section{max-width:900px}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-section-grid{display:block}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-section-card{padding:22px 4px;border:0;border-bottom:1px solid color-mix(in srgb,var(--tpw-primary) 18%,transparent);border-radius:0;background:transparent}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 16px;align-items:center;padding:16px 0}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-item img{grid-column:1/-1;width:100%;max-height:220px;object-fit:cover;border-radius:12px}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-section-header{background:transparent;color:var(--tpw-text);border-bottom:1px solid color-mix(in srgb,var(--tpw-primary) 20%,transparent)}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-section-hero{min-height:320px;display:block;text-align:left;padding:62px 8%;background:linear-gradient(120deg,var(--tpw-primary),color-mix(in srgb,var(--tpw-primary) 54%,var(--tpw-accent)));}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-hero-copy{max-width:760px;width:100%}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-section-hero h1{font-size:clamp(38px,6vw,72px);line-height:1.04}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-hero-image-frame{width:100%;max-width:none;height:auto;max-height:520px;aspect-ratio:16/7;margin-top:28px;border-radius:3px}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-hero-image-frame .tpw-hero-image{width:100%!important;height:100%!important;max-height:none!important}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-gallery-section{max-width:1440px;padding-top:34px}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-gallery-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-gallery-grid figure{aspect-ratio:4/3;border-radius:3px}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-gallery-grid img{height:100%;max-height:none;transition:transform .35s ease}
        .tpw-universal-site[data-template="gallery-photo"] .tpw-gallery-grid figure:hover img{transform:scale(1.025)}
        .tpw-universal-site[data-template="product-catalog"] .tpw-section-header{background:transparent;color:var(--tpw-text);border-bottom:1px solid #0001}
        .tpw-universal-site[data-template="product-catalog"] .tpw-section-hero{min-height:300px;justify-content:flex-start;text-align:left;color:var(--tpw-text);background:transparent;padding:56px 7%}
        .tpw-universal-site[data-template="product-catalog"] .tpw-section-hero h1{font-size:clamp(34px,5vw,58px)}
        .tpw-universal-site[data-template="product-catalog"] .tpw-section-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
        .tpw-universal-site[data-template="product-catalog"] .tpw-section-card{padding:0;border:0;border-radius:0;background:transparent}
        .tpw-universal-site[data-template="product-catalog"] .tpw-section-card img{height:250px;object-fit:cover;border-radius:12px}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-header{background:transparent;color:var(--tpw-text);padding:26px 7%}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-hero{min-height:440px;justify-content:flex-start;text-align:left;background:transparent;color:var(--tpw-text);padding:78px 9%}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-hero h1{font-size:clamp(48px,8vw,100px);letter-spacing:-.07em;line-height:.95}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-hero h2{color:var(--tpw-primary)}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-card{padding:0;border:0;background:transparent}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-card img{aspect-ratio:4/3;height:auto;max-height:none;border-radius:2px}
        .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-card:nth-child(even){transform:translateY(34px)}
        /* Theme Style only changes the visual skin; it does not change the template composition. */
        .tpw-universal-site[data-theme="botanical"] .tpw-section{border-radius:0}
        .tpw-universal-site[data-theme="editorial"] .tpw-section{background:color-mix(in srgb,#f5f3ef 88%,transparent)}
        .tpw-universal-site[data-theme="coffeehouse"] .tpw-section{background:color-mix(in srgb,#f8f0e7 91%,transparent)}
        .tpw-universal-site[data-theme="showcase"] .tpw-section{background:color-mix(in srgb,#fff 92%,transparent)}
        .tpw-universal-site[data-theme="expedition"] .tpw-section{background:color-mix(in srgb,#f0f0e8 90%,transparent)}
        /* Template-controlled image frames: source image remains untouched. */
        .tpw-universal-site .tpw-header-brand{min-width:0;max-width:100%}
        .tpw-universal-site .tpw-header-logo{display:block!important;width:clamp(42px,8vw,88px)!important;height:clamp(42px,8vw,88px)!important;max-width:88px!important;max-height:88px!important;min-width:0;flex:0 0 auto;object-fit:contain!important;border-radius:0!important;overflow:hidden}
        .tpw-universal-site .tpw-header-avatar{display:block!important;width:64px!important;height:64px!important;max-width:64px!important;max-height:64px!important;flex:0 0 auto;object-fit:cover!important}
        .tpw-universal-site .tpw-section-hero{min-width:0;overflow:hidden}
        .tpw-universal-site .tpw-hero-copy{flex:1 1 58%;min-width:0;width:auto;max-width:58%;overflow-wrap:normal;word-break:normal}
        .tpw-universal-site .tpw-section-hero h1{max-width:100%;overflow-wrap:break-word;word-break:normal}
        .tpw-universal-site .tpw-hero-image{flex:0 1 38%;width:38%;max-width:420px;min-width:0;max-height:390px;aspect-ratio:16/9;object-fit:cover;clip-path:inset(0 round 18px)}
        .tpw-universal-site .tpw-product-image-frame{width:100%;aspect-ratio:1/1;max-height:250px;overflow:hidden;border-radius:12px;margin-bottom:12px;background:#eee}
        .tpw-universal-site .tpw-product-image-frame img{width:100%;height:100%;max-height:none;object-fit:cover}
        .tpw-universal-site .tpw-service-image-frame{width:100%;aspect-ratio:4/3;max-height:220px;overflow:hidden;border-radius:10px;margin-bottom:14px;background:#e8e8e8}
        .tpw-universal-site .tpw-service-image-frame img{display:block;width:100%;height:100%;max-height:none;object-fit:cover}
        .tpw-universal-site .tpw-card-image-placeholder{width:100%;aspect-ratio:4/3;max-height:220px;margin-bottom:14px;border:1px dashed #9aaa8d;border-radius:10px;background:#f5f6f2;color:#52624b;cursor:pointer}
        .tpw-universal-site .tpw-section-card img{max-width:100%;max-height:280px;object-fit:cover;overflow:hidden}
        .tpw-universal-site .tpw-gallery-grid img{width:100%;height:clamp(150px,22vw,280px);max-height:280px;object-fit:cover;overflow:hidden}
        .tpw-universal-site[data-template="business-profile"] .tpw-section-hero{display:flex;gap:clamp(18px,3vw,34px)}
        .tpw-universal-site[data-template="business-profile"] .tpw-hero-copy{flex:1 1 58%;max-width:58%;min-width:0}
        .tpw-universal-site[data-template="business-profile"] .tpw-hero-image{flex:0 1 34%;width:34%;max-width:360px;aspect-ratio:4/5;max-height:360px;clip-path:inset(0 round 18px)}
        /* Template Guide controls image frame dimensions; original files are preserved. */
        .tpw-universal-site .tpw-header-brand{min-width:0;max-width:100%}
        .tpw-universal-site .tpw-header-logo{display:block!important;width:clamp(42px,8vw,88px)!important;height:clamp(42px,8vw,88px)!important;max-width:88px!important;max-height:88px!important;min-width:0;flex:0 0 auto;object-fit:contain!important;border-radius:0!important;overflow:hidden}
        .tpw-universal-site .tpw-header-avatar{display:block!important;width:64px!important;height:64px!important;max-width:64px!important;max-height:64px!important;flex:0 0 auto;object-fit:cover!important}
        .tpw-universal-site .tpw-section-hero{min-width:0;overflow:hidden}
        .tpw-universal-site .tpw-hero-copy{flex:1 1 58%;min-width:0;width:auto;max-width:58%;overflow-wrap:normal;word-break:normal}
        .tpw-universal-site .tpw-section-hero h1{max-width:100%;overflow-wrap:break-word;word-break:normal}
        .tpw-universal-site .tpw-hero-image{flex:0 1 38%;width:38%;max-width:420px;min-width:0;max-height:390px;aspect-ratio:16/9;object-fit:cover;clip-path:inset(0 round 18px)}
        .tpw-universal-site .tpw-product-image-frame{width:100%;aspect-ratio:1/1;max-height:250px;overflow:hidden;border-radius:12px;margin-bottom:12px;background:#eee}
        .tpw-universal-site .tpw-product-image-frame img{width:100%;height:100%;max-height:none;object-fit:cover}
        .tpw-universal-site .tpw-service-image-frame{width:100%;aspect-ratio:4/3;max-height:220px;overflow:hidden;border-radius:10px;margin-bottom:14px;background:#e8e8e8}
        .tpw-universal-site .tpw-service-image-frame img{display:block;width:100%;height:100%;max-height:none;object-fit:cover}
        .tpw-universal-site .tpw-card-image-placeholder{width:100%;aspect-ratio:4/3;max-height:220px;margin-bottom:14px;border:1px dashed #9aaa8d;border-radius:10px;background:#f5f6f2;color:#52624b;cursor:pointer}
        .tpw-universal-site .tpw-section-card img{max-width:100%;max-height:280px;object-fit:cover;overflow:hidden}
        .tpw-universal-site .tpw-gallery-grid img{width:100%;height:clamp(150px,22vw,280px);max-height:280px;object-fit:cover;overflow:hidden}
        .tpw-universal-site[data-template="business-profile"] .tpw-section-hero{display:flex;gap:clamp(18px,3vw,34px)}
        .tpw-universal-site[data-template="business-profile"] .tpw-hero-copy{flex:1 1 58%;max-width:58%;min-width:0}
        .tpw-universal-site[data-template="business-profile"] .tpw-hero-image{flex:0 1 34%;width:34%;max-width:360px;aspect-ratio:4/5;max-height:360px;clip-path:inset(0 round 18px)}
        @media(max-width:650px){
          .tpw-universal-site .tpw-contact-layout{grid-template-columns:minmax(0,1fr);gap:22px}
          .tpw-universal-site .tpw-contact-map{min-height:240px;aspect-ratio:4/3}
          .tpw-universal-site .tpw-marketing-whatsapp{right:14px;bottom:calc(14px + env(safe-area-inset-bottom));min-height:46px;padding:0 14px}
          .tpw-universal-site .tpw-header-nav{display:none}
          .tpw-universal-site .tpw-section-hero{padding:58px 6%;display:block;text-align:left}
          .tpw-universal-site .tpw-hero-image{width:100%;max-width:100%;max-height:340px;margin-top:24px;aspect-ratio:16/10}
          .tpw-universal-site .tpw-hero-copy{width:100%;max-width:100%;min-width:0}
          .tpw-universal-site .tpw-header-logo{width:56px!important;height:56px!important;max-width:56px!important;max-height:56px!important}
          .tpw-universal-site .tpw-service-image-frame{max-height:220px}
          .tpw-universal-site .tpw-section{padding:32px 6%}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-copy{max-width:none;flex-basis:auto}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image{width:100%;aspect-ratio:16/10;border-radius:14px}
          .tpw-universal-site[data-template="personal-cv"] .tpw-section-grid,.tpw-universal-site[data-template="product-catalog"] .tpw-section-grid,.tpw-universal-site[data-template="creative-portfolio"] .tpw-section-grid{grid-template-columns:1fr}
          .tpw-universal-site[data-template="personal-cv"] .tpw-header-avatar{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;max-width:44px!important;max-height:44px!important;flex:0 0 44px!important;border-radius:10px!important;object-fit:cover!important;object-position:center!important}
          .tpw-universal-site[data-template="gallery-photo"] .tpw-gallery-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
          .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-card:nth-child(even){transform:none}
          .tpw-universal-site[data-theme="editorial"] .tpw-section-hero{text-align:left}
        }
        @media(min-width:651px){
          .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-section .tpw-section-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:22px!important}
          .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-category-items{display:grid!important;grid-template-columns:1fr!important;gap:8px!important}
          .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-item{grid-template-columns:112px minmax(0,1fr)!important}
        }
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-section .tpw-section-grid{grid-template-columns:1fr!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-category{min-width:0!important;padding:0 0 8px!important;border:0!important;border-radius:0!important;background:transparent!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-category-items{display:grid!important;grid-template-columns:1fr!important;gap:8px!important;min-width:0!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-item{display:grid!important;grid-template-columns:96px minmax(0,1fr)!important;align-items:start!important;gap:12px!important;min-width:0!important;padding:12px 0!important;border-bottom:1px solid color-mix(in srgb,var(--tpw-accent) 28%,transparent)!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-thumb{width:96px!important;height:96px!important;min-width:96px!important;max-width:96px!important;aspect-ratio:1!important;overflow:hidden!important;border-radius:8px!important;margin:0!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-thumb img{display:block!important;width:100%!important;height:100%!important;max-height:none!important;object-fit:cover!important;border-radius:8px!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-item-info{display:grid!important;gap:7px!important;min-width:0!important;width:100%!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-title-row{display:flex!important;align-items:flex-start!important;justify-content:space-between!important;gap:10px!important;width:100%!important;min-width:0!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-title-row strong{flex:1 1 auto!important;min-width:0!important;max-width:calc(100% - 100px)!important;margin:0!important;line-height:1.25!important;overflow-wrap:anywhere!important;word-break:normal!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-price{flex:0 0 auto!important;min-width:64px!important;margin:0!important;color:var(--tpw-accent)!important;font-size:14px!important;font-weight:800!important;text-align:right!important;white-space:nowrap!important}
        .tpw-universal-site:is([data-template="digital-menu"],[data-master-template="digital-menu"]) .tpw-menu-item-info p{grid-column:1/-1!important;width:100%!important;max-width:none!important;margin:0!important;line-height:1.55!important;overflow-wrap:anywhere!important;white-space:normal!important}

        /* Business Profile frame constraints: prevent uploaded assets from controlling layout. */
        .tpw-universal-site .tpw-section-header{min-width:0;overflow:hidden}
        .tpw-universal-site .tpw-header-brand{display:flex;align-items:center;gap:14px;min-width:0;max-width:100%;flex-wrap:nowrap}
        .tpw-universal-site .tpw-header-logo{display:block!important;flex:0 0 88px!important;width:88px!important;height:88px!important;min-width:0!important;max-width:88px!important;min-height:0!important;max-height:88px!important;object-fit:contain!important;object-position:50% 50%;border-radius:0!important;overflow:hidden;transform-origin:center center}
        .tpw-universal-site .tpw-header-brand>div{min-width:0;overflow-wrap:anywhere}
        .tpw-universal-site .tpw-section-hero{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:clamp(18px,3vw,36px);min-width:0;overflow:hidden}
        .tpw-universal-site .tpw-hero-copy{box-sizing:border-box;flex:1 1 58%;width:58%;max-width:58%;min-width:280px;overflow:hidden}
        .tpw-universal-site .tpw-section-hero h1{display:block;width:100%;max-width:100%;min-width:0;font-size:clamp(30px,4.2vw,56px);line-height:1.08;white-space:normal;overflow-wrap:break-word;word-break:normal}
        .tpw-universal-site .tpw-hero-image{box-sizing:border-box;display:block;flex:0 1 34%;width:34%;min-width:0;max-width:360px;height:auto;max-height:360px;aspect-ratio:4/5;object-fit:cover;overflow:hidden;transform-origin:center center}
        .tpw-universal-site .tpw-editable-target{max-width:100%;box-sizing:border-box}
        @media(max-width:650px){
          .tpw-universal-site .tpw-section-hero{display:block;padding:42px 6%;text-align:left}
          .tpw-universal-site .tpw-hero-copy{width:100%;max-width:100%;min-width:0}
          .tpw-universal-site .tpw-hero-image{width:100%;max-width:100%;max-height:320px;aspect-ratio:16/10;margin-top:20px}
          .tpw-universal-site .tpw-header-logo{flex:0 0 64px!important;width:64px!important;height:64px!important;max-width:64px!important;max-height:64px!important}
        }
        /* Crop V2: clipping belongs to the frame, never to the transformed image. */
        .tpw-universal-site .tpw-header-logo-frame{display:block;flex:0 0 88px;width:88px;height:88px;max-width:88px;max-height:88px;overflow:hidden;position:relative;}
        .tpw-universal-site .tpw-header-logo-frame .tpw-header-logo{display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important;transform:none!important;}
        .tpw-universal-site .tpw-hero-image-frame{display:block;position:relative;flex:0 1 34%;width:34%;max-width:360px;min-width:0;height:360px;max-height:360px;aspect-ratio:4/5;overflow:hidden;border-radius:18px;}
        .tpw-universal-site .tpw-hero-image-frame .tpw-hero-image{display:block!important;flex:none!important;width:100%!important;height:100%!important;min-width:0!important;max-width:none!important;min-height:0!important;max-height:none!important;aspect-ratio:auto!important;object-fit:cover!important;border-radius:0!important;clip-path:none!important;}
        .tpw-universal-site .tpw-service-image-frame,.tpw-universal-site .tpw-product-image-frame,.tpw-universal-site .tpw-gallery-grid figure{position:relative;overflow:hidden;}
        .tpw-universal-site .tpw-service-image-frame img,.tpw-universal-site .tpw-product-image-frame img,.tpw-universal-site .tpw-gallery-grid figure img{display:block;width:100%;height:100%;max-height:none;object-fit:cover;}
        @media(min-width:651px){
          .tpw-universal-site[data-template="business-profile"] .tpw-section-hero{min-height:520px;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-copy{flex-basis:48%!important;width:48%!important;max-width:48%!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame{flex:none!important;width:48%!important;max-width:560px!important;height:480px!important;max-height:480px!important;aspect-ratio:5/4!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame + .tpw-hero-image{width:48%!important;max-width:560px!important;height:480px!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame .tpw-hero-image,.tpw-universal-site[data-template="business-profile"] .tpw-hero-image{width:100%!important;max-width:560px!important;height:480px!important;max-height:480px!important;aspect-ratio:5/4!important;border-radius:14px!important;margin:0!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame .tpw-hero-image{width:100%!important;max-width:none!important;height:100%!important;max-height:none!important;object-fit:cover!important;}
        }
        @media(max-width:650px){
          .tpw-universal-site .tpw-contact-layout{grid-template-columns:minmax(0,1fr)!important;width:100%!important;max-width:100%!important;}
          .tpw-universal-site .tpw-contact-details,.tpw-universal-site .tpw-contact-map{width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box;}
          .tpw-universal-site .tpw-header-logo-frame{flex-basis:64px;width:64px;height:64px;max-width:64px;max-height:64px;}
          .tpw-universal-site .tpw-hero-image-frame{width:100%;max-width:100%;height:auto;max-height:320px;aspect-ratio:16/10;margin-top:20px;}
          .tpw-universal-site .tpw-hero-image-frame .tpw-hero-image{height:100%!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame{width:100%!important;max-width:100%!important;height:auto!important;max-height:none!important;aspect-ratio:16/10!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame,.tpw-universal-site[data-template="business-profile"] .tpw-section-hero>span{display:block!important;flex:none!important;width:100%!important;max-width:100%!important;height:280px!important;max-height:280px!important;aspect-ratio:16/10!important;margin-top:20px!important;}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame .tpw-hero-image,.tpw-universal-site[data-template="business-profile"] .tpw-section-hero>span>.tpw-hero-image,.tpw-universal-site[data-template="business-profile"] .tpw-hero-image{display:block!important;flex:none!important;width:100%!important;max-width:100%!important;height:280px!important;max-height:280px!important;margin-top:0!important;aspect-ratio:16/10!important;border-radius:14px!important;object-fit:cover!important;}
        }
        /* Theme skin is applied after template composition; it never changes the layout. */
        .tpw-universal-site[data-theme="dark"]{color:var(--tpw-text);background-color:var(--tpw-background)}
        .tpw-universal-site[data-theme="dark"] .tpw-section{background:color-mix(in srgb,var(--tpw-background) 94%,#000 6%);color:var(--tpw-text)}
        .tpw-universal-site[data-theme="dark"] .tpw-section h2,.tpw-universal-site[data-theme="dark"] .tpw-section-card h3{color:var(--tpw-accent)}
        .tpw-universal-site[data-theme="dark"] .tpw-section-card{background:var(--tpw-card-background);border-color:color-mix(in srgb,var(--tpw-accent) 28%,transparent);color:var(--tpw-text)}
        .tpw-universal-site[data-theme="dark"] .tpw-section-header{background:var(--tpw-header-background);color:var(--tpw-header-text)}
        .tpw-universal-site[data-theme="dark"] .tpw-section-hero{background-image:linear-gradient(115deg,color-mix(in srgb,var(--tpw-background) 82%,#000 18%),var(--tpw-primary));color:var(--tpw-text)}
        .tpw-universal-site[data-theme="dark"] .tpw-contact{background:color-mix(in srgb,var(--tpw-background) 88%,var(--tpw-primary) 12%)}
        .tpw-universal-site[data-theme="dark"] .tpw-universal-footer{background:var(--tpw-footer-background);color:var(--tpw-text)}
        .tpw-universal-site[data-theme="light"]{color:var(--tpw-text);background-color:var(--tpw-background)}
        .tpw-universal-site[data-theme="light"] .tpw-section{background:color-mix(in srgb,var(--tpw-background) 94%,#fff 6%);color:var(--tpw-text)}
        .tpw-universal-site[data-theme="light"] .tpw-section-card{background:var(--tpw-card-background);border-color:color-mix(in srgb,var(--tpw-primary) 16%,transparent);box-shadow:0 8px 24px color-mix(in srgb,var(--tpw-primary) 7%,transparent)}
        .tpw-universal-site[data-theme="light"] .tpw-section-header{background:var(--tpw-header-background);color:var(--tpw-header-text)}
        .tpw-universal-site[data-theme="light"] .tpw-section-hero{background-image:linear-gradient(120deg,var(--tpw-primary),color-mix(in srgb,var(--tpw-primary) 62%,var(--tpw-accent)));color:#fff}
        .tpw-universal-site[data-theme="light"] .tpw-universal-footer{background:var(--tpw-footer-background);color:var(--tpw-text)}
        .tpw-universal-site[data-theme="colorful"]{color:var(--tpw-text);background-color:var(--tpw-background)}
        .tpw-universal-site[data-theme="colorful"] .tpw-section{background:var(--tpw-background);color:var(--tpw-text)}
        .tpw-universal-site[data-theme="colorful"] .tpw-section h2{color:var(--tpw-primary);border-color:var(--tpw-accent)}
        .tpw-universal-site[data-theme="colorful"] .tpw-section-card{background:var(--tpw-card-background);border:2px solid var(--tpw-text);border-radius:5px;box-shadow:5px 5px 0 color-mix(in srgb,var(--tpw-text) 80%,transparent)}
        .tpw-universal-site[data-theme="colorful"] .tpw-section-card h3{color:var(--tpw-primary)}
        .tpw-universal-site[data-theme="colorful"] .tpw-section-header{background:var(--tpw-header-background);color:var(--tpw-header-text)}
        .tpw-universal-site[data-theme="colorful"] .tpw-section-hero{background-image:linear-gradient(120deg,var(--tpw-primary),var(--tpw-accent) 58%,var(--tpw-background));color:#171717}
        .tpw-universal-site[data-theme="colorful"] .tpw-universal-footer{background:var(--tpw-footer-background);color:var(--tpw-header-text)}
        .tpw-universal-site .tpw-contact-list a{display:inline-flex;align-items:center;gap:6px;padding:7px 11px;margin:3px 4px 3px 0;border:1px solid color-mix(in srgb,var(--tpw-accent) 55%,transparent);border-radius:7px;color:var(--tpw-primary);text-decoration:none}
        .tpw-universal-site[data-theme="dark"] .tpw-contact-list a{color:var(--tpw-accent)}
        .tpw-universal-site .tpw-contact-list .tpw-contact-whatsapp{background:var(--tpw-primary);border-color:var(--tpw-primary);color:var(--tpw-header-text)!important}
        /* Digital Menu final menu composition: category grid on desktop and horizontal cards on mobile. */
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-section .tpw-section-grid,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-section .tpw-section-grid{display:grid!important;width:100%!important;max-width:100%!important;min-width:0!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:20px!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-category,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-category{min-width:0!important;padding:18px!important;border:1px solid color-mix(in srgb,var(--tpw-accent) 24%,transparent)!important;border-radius:8px!important;background:color-mix(in srgb,var(--tpw-card-background) 92%,transparent)!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-category h3,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-category h3{margin:0 0 8px!important;padding:0!important;border:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-category-items,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-category-items{display:grid!important;grid-template-columns:1fr!important;gap:4px!important;min-width:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-item,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-item{display:grid!important;grid-template-columns:112px minmax(0,1fr)!important;align-items:start!important;gap:12px!important;width:100%!important;min-width:0!important;padding:12px 0!important;border-bottom:1px solid color-mix(in srgb,var(--tpw-accent) 22%,transparent)!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-thumb,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-thumb{display:block!important;width:112px!important;height:112px!important;min-width:112px!important;max-width:112px!important;aspect-ratio:1/1!important;overflow:hidden!important;border-radius:8px!important;margin:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-thumb img,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-thumb img{display:block!important;width:100%!important;height:100%!important;max-height:none!important;object-fit:cover!important;border-radius:8px!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-item-info,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-item-info{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:6px!important;width:100%!important;min-width:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-title-row,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-title-row{display:flex!important;align-items:flex-start!important;justify-content:space-between!important;gap:8px!important;width:100%!important;min-width:0!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-title-row strong,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-title-row strong{flex:1 1 auto!important;min-width:0!important;max-width:calc(100% - 96px)!important;line-height:1.25!important;overflow-wrap:anywhere!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-price,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-price{flex:0 0 auto!important;min-width:72px!important;margin:0!important;font-size:14px!important;font-weight:800!important;text-align:right!important;white-space:nowrap!important;color:var(--tpw-accent)!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-item-info p,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-item-info p{width:100%!important;max-width:none!important;margin:0!important;line-height:1.5!important;overflow-wrap:anywhere!important}
        .tpw-universal-site[data-template="digital-menu"] .tpw-menu-favorite,
        .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-favorite{justify-self:start!important;width:auto!important}
        @media(max-width:650px){
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-section .tpw-section-grid,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-section .tpw-section-grid{display:grid!important;width:100%!important;max-width:100%!important;min-width:0!important;grid-template-columns:minmax(0,1fr)!important;gap:10px!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-category,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-category{padding:0!important;border:0!important;background:transparent!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-category-items,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-category-items{gap:0!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-item,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-item{grid-template-columns:96px minmax(0,1fr)!important;gap:12px!important;width:100%!important;padding:14px 0!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-thumb,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-thumb{width:96px!important;height:96px!important;min-width:96px!important;max-width:96px!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-title-row strong,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-title-row strong{max-width:calc(100% - 82px)!important}
          .tpw-universal-site[data-template="digital-menu"] .tpw-menu-price,
          .tpw-universal-site[data-master-template="digital-menu"] .tpw-menu-price{min-width:62px!important;font-size:13px!important}
        }
        /* Master configuration owns visual composition; this renderer maps its tokens to supported layouts. */
        .tpw-universal-site .tpw-header-logo-frame{flex:0 1 var(--tpw-logo-max-width);width:min(22vw,var(--tpw-logo-max-width));height:min(18vw,var(--tpw-logo-max-height));max-width:var(--tpw-logo-max-width);max-height:var(--tpw-logo-max-height);overflow:hidden}
        .tpw-universal-site .tpw-header-logo-frame .tpw-header-logo{object-fit:contain!important;object-position:center!important;transform:none!important}
        .tpw-universal-site[data-master-template] .tpw-header-logo{width:100%!important;height:100%!important;max-width:var(--tpw-logo-max-width)!important;max-height:var(--tpw-logo-max-height)!important;object-fit:contain!important;transform:none!important}
        .tpw-universal-site[data-master-template] .tpw-header-logo-frame{flex:0 1 auto!important}
        .tpw-universal-site[data-template="personal-cv"] .tpw-header-avatar{width:52px!important;height:52px!important;min-width:52px!important;min-height:52px!important;max-width:52px!important;max-height:52px!important;flex:0 0 52px!important;border-radius:12px!important;object-fit:cover!important;object-position:center!important}
        .tpw-universal-site[data-template="personal-cv"] .tpw-hero-image-frame{flex:0 0 260px!important;width:260px!important;max-width:260px!important;height:260px!important;max-height:260px!important;aspect-ratio:1/1!important}
        .tpw-universal-site[data-template="personal-cv"] .tpw-hero-image-frame .tpw-hero-image{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important;object-position:center!important}
        .tpw-universal-site[data-master-template] .tpw-section-header[data-master-layout="centered-brand"]{justify-content:center;text-align:center}
        .tpw-universal-site[data-master-template] .tpw-section-header[data-master-layout="minimal-brand"],.tpw-universal-site[data-master-template] .tpw-section-header[data-master-layout="profile-header"],.tpw-universal-site[data-master-template] .tpw-section-header[data-master-layout="brand-header"]{background:transparent;color:var(--tpw-text);padding:22px 7%;border-bottom:1px solid color-mix(in srgb,var(--tpw-primary) 20%,transparent)}
        .tpw-universal-site[data-master-hero="split"] .tpw-section-hero{display:flex;align-items:center;justify-content:space-between;text-align:left;gap:clamp(18px,3vw,36px)}
        .tpw-universal-site[data-master-hero="split"] .tpw-hero-copy{flex:1 1 52%;width:auto;max-width:58%;min-width:0}
        .tpw-universal-site[data-master-hero="profile"] .tpw-section-hero{display:flex;align-items:center;justify-content:flex-start;text-align:left;gap:clamp(20px,5vw,64px)}
        .tpw-universal-site[data-master-hero="profile"] .tpw-hero-copy{max-width:62%;min-width:0}
        .tpw-universal-site[data-master-hero="centered"] .tpw-section-hero{display:block;text-align:center}
        .tpw-universal-site[data-master-hero="centered"] .tpw-hero-copy{width:100%;max-width:760px;margin:0 auto}
        .tpw-universal-site[data-master-hero="catalog"] .tpw-section-hero{display:flex;align-items:center;justify-content:flex-start;text-align:left}
        .tpw-universal-site[data-master-hero="catalog"] .tpw-hero-copy{max-width:68%;min-width:0}
        .tpw-universal-site[data-master-hero="statement"] .tpw-section-hero{display:flex;align-items:center;justify-content:flex-start;text-align:left}
        .tpw-universal-site[data-master-hero="statement"] .tpw-section-hero h1{font-size:clamp(42px,7vw,92px);line-height:1}
        .tpw-universal-site[data-master-hero="gallery"] .tpw-section-hero{display:block;text-align:left}
        .tpw-universal-site[data-master-layout="categorized-list"] .tpw-section-grid{display:block}
        .tpw-universal-site[data-master-layout="categorized-list"] .tpw-section-card{border:0;border-bottom:1px solid color-mix(in srgb,var(--tpw-primary) 20%,transparent);border-radius:0;background:transparent}
        .tpw-universal-site[data-master-layout="product-grid"] .tpw-section-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
        .tpw-universal-site[data-master-layout="product-grid"] .tpw-section-card{padding:0;border:0;border-radius:0;background:transparent}
        .tpw-universal-site[data-master-layout="service-grid"] .tpw-section-grid,.tpw-universal-site[data-master-layout="benefit-grid"] .tpw-section-grid{grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}
        .tpw-universal-site[data-master-layout="editorial-copy"]{max-width:900px}
        .tpw-universal-site[data-master-layout="timeline"] .tpw-section-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        .tpw-universal-site[data-master-layout="inline-list"] .tpw-section-grid{display:flex;flex-wrap:wrap;gap:10px}
        .tpw-universal-site[data-master-layout="filmstrip"] .tpw-gallery-grid{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(220px,1fr);overflow-x:auto}
        .tpw-universal-site[data-master-layout="masonry"] .tpw-gallery-grid{columns:3 220px;display:block}
        .tpw-universal-site[data-master-layout="masonry"] .tpw-gallery-grid figure{break-inside:avoid;margin-bottom:14px}
        .tpw-universal-site[data-master-layout="asymmetric-grid"] .tpw-section-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:28px}
        @media(max-width:650px){
          .tpw-universal-site .tpw-section-hero{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;width:100%!important;min-width:0!important;text-align:left!important}
          .tpw-universal-site .tpw-hero-copy{display:block!important;box-sizing:border-box!important;flex:none!important;width:100%!important;max-width:100%!important;min-width:0!important}
          .tpw-universal-site .tpw-section-hero h1,.tpw-universal-site .tpw-section-hero h2,.tpw-universal-site .tpw-hero-intro{display:block!important;box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important}
          .tpw-universal-site[data-master-hero="split"] .tpw-section-hero,.tpw-universal-site[data-master-hero="profile"] .tpw-section-hero,.tpw-universal-site[data-master-hero="catalog"] .tpw-section-hero,.tpw-universal-site[data-master-hero="statement"] .tpw-section-hero{display:flex!important;flex-direction:column!important;text-align:left!important}
          .tpw-universal-site[data-master-hero="split"] .tpw-hero-copy,.tpw-universal-site[data-master-hero="profile"] .tpw-hero-copy,.tpw-universal-site[data-master-hero="catalog"] .tpw-hero-copy{width:100%!important;max-width:100%!important;min-width:0!important}
          .tpw-universal-site .tpw-cv-avatar{width:44px!important;max-width:44px!important;height:auto!important;max-height:none!important;flex:0 0 44px!important}
          .tpw-universal-site[data-master-layout="timeline"] .tpw-section-grid,.tpw-universal-site[data-master-layout="asymmetric-grid"] .tpw-section-grid{grid-template-columns:1fr}
          .tpw-universal-site[data-master-layout="product-grid"] .tpw-section-grid{grid-template-columns:1fr}
          .tpw-universal-site[data-master-layout="masonry"] .tpw-gallery-grid{columns:2 140px}
          .tpw-universal-site[data-template="personal-cv"] .tpw-header-avatar{width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;max-width:44px!important;max-height:44px!important;flex:0 0 44px!important;border-radius:10px!important}
          .tpw-universal-site[data-template="personal-cv"] .tpw-hero-image-frame{flex:none!important;width:min(68vw,260px)!important;max-width:260px!important;height:auto!important;max-height:none!important;margin:20px auto 0!important}
        }
        .tpw-universal-site[data-template="personal-cv"] .tpw-section-hero,.tpw-universal-site[data-master-template="personal-cv"] .tpw-section-hero{justify-content:space-between;text-align:left;background:transparent;color:var(--tpw-text)}
        .tpw-universal-site[data-template="personal-cv"] .tpw-hero-copy,.tpw-universal-site[data-master-template="personal-cv"] .tpw-hero-copy{flex:1 1 58%;width:auto;max-width:58%;min-width:0}
        .tpw-universal-site[data-template="personal-cv"] .tpw-hero-image-frame,.tpw-universal-site[data-master-template="personal-cv"] .tpw-hero-image-frame{flex:0 0 clamp(260px,30vw,320px)!important;width:clamp(260px,30vw,320px)!important;max-width:320px!important;min-width:260px!important;height:auto!important;max-height:none!important;aspect-ratio:4/5!important;overflow:hidden}
        .tpw-universal-site[data-template="personal-cv"] .tpw-hero-image-frame .tpw-hero-image,.tpw-universal-site[data-master-template="personal-cv"] .tpw-hero-image-frame .tpw-hero-image{display:block!important;flex:none!important;width:100%!important;height:100%!important;min-width:0!important;max-width:none!important;max-height:none!important;margin:0!important;aspect-ratio:auto!important;object-fit:cover!important;object-position:center center!important}
        @media(max-width:650px){
          .tpw-universal-site[data-template="personal-cv"] .tpw-hero-image-frame,.tpw-universal-site[data-master-template="personal-cv"] .tpw-hero-image-frame{flex:none!important;width:min(88vw,320px)!important;max-width:100%!important;min-width:0!important;height:auto!important;max-height:none!important;aspect-ratio:4/5!important;margin:24px auto 0!important}
        }
        /* Template-specific hero media: keep catalog and portfolio artwork dominant
           without changing product cards, project cards, or gallery ratios. */
        @media(min-width:651px){
          .tpw-universal-site[data-template="business-profile"] .tpw-section-hero,
          .tpw-universal-site[data-master-template="business-profile"] .tpw-section-hero{min-height:520px!important}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-copy,
          .tpw-universal-site[data-master-template="business-profile"] .tpw-hero-copy{flex:1 1 48%!important;width:48%!important;max-width:48%!important}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame,
          .tpw-universal-site[data-master-template="business-profile"] .tpw-hero-image-frame{flex:0 0 50%!important;width:50%!important;max-width:560px!important;height:480px!important;max-height:480px!important;aspect-ratio:5/4!important}
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame .tpw-hero-image,
          .tpw-universal-site[data-template="business-profile"] .tpw-section-hero>.tpw-hero-image,
          .tpw-universal-site[data-master-template="business-profile"] .tpw-hero-image-frame .tpw-hero-image{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:cover!important}

          .tpw-universal-site[data-template="product-catalog"] .tpw-section-hero,
          .tpw-universal-site[data-master-template="product-catalog"] .tpw-section-hero{min-height:420px!important;gap:clamp(24px,4vw,48px)!important}
          .tpw-universal-site[data-template="product-catalog"] .tpw-hero-copy,
          .tpw-universal-site[data-master-template="product-catalog"] .tpw-hero-copy{flex:1 1 48%!important;width:48%!important;max-width:48%!important}
          .tpw-universal-site[data-template="product-catalog"] .tpw-hero-image,
          .tpw-universal-site[data-master-template="product-catalog"] .tpw-hero-image{display:block!important;flex:0 0 44%!important;width:44%!important;max-width:none!important;height:360px!important;max-height:360px!important;aspect-ratio:16/10!important;object-fit:cover!important;border-radius:18px!important}

          .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-hero,
          .tpw-universal-site[data-master-template="creative-portfolio"] .tpw-section-hero{min-height:480px!important;gap:clamp(24px,4vw,48px)!important}
          .tpw-universal-site[data-template="creative-portfolio"] .tpw-hero-copy,
          .tpw-universal-site[data-master-template="creative-portfolio"] .tpw-hero-copy{flex:1 1 48%!important;width:48%!important;max-width:48%!important}
          .tpw-universal-site[data-template="creative-portfolio"] .tpw-hero-image,
          .tpw-universal-site[data-master-template="creative-portfolio"] .tpw-hero-image{display:block!important;flex:0 0 44%!important;width:44%!important;max-width:none!important;height:390px!important;max-height:390px!important;aspect-ratio:16/10!important;object-fit:cover!important;border-radius:4px!important}
        }
        @media(max-width:650px){
          .tpw-universal-site[data-template="business-profile"] .tpw-hero-image-frame,
          .tpw-universal-site[data-template="business-profile"] .tpw-section-hero>.tpw-hero-image,
          .tpw-universal-site[data-master-template="business-profile"] .tpw-hero-image-frame{width:100%!important;max-width:100%!important;height:280px!important;max-height:280px!important;aspect-ratio:16/10!important;margin-top:20px!important}
          .tpw-universal-site[data-template="product-catalog"] .tpw-section-hero,
          .tpw-universal-site[data-master-template="product-catalog"] .tpw-section-hero,
          .tpw-universal-site[data-template="creative-portfolio"] .tpw-section-hero,
          .tpw-universal-site[data-master-template="creative-portfolio"] .tpw-section-hero{display:flex!important;flex-direction:column!important;min-height:0!important}
          .tpw-universal-site[data-template="product-catalog"] .tpw-hero-image,
          .tpw-universal-site[data-master-template="product-catalog"] .tpw-hero-image,
          .tpw-universal-site[data-template="creative-portfolio"] .tpw-hero-image,
          .tpw-universal-site[data-master-template="creative-portfolio"] .tpw-hero-image{flex:none!important;width:100%!important;max-width:100%!important;height:auto!important;max-height:none!important;aspect-ratio:16/10!important;margin-top:20px!important}
        }
      `}</style>
    </main>
  )
}
