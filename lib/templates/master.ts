import type { CoreTemplateKey, TemplateKey } from "./registry"
import type { PresetThemeKey } from "./themes"

export type MasterFieldKind =
  | "text"
  | "textarea"
  | "url"
  | "email"
  | "phone"
  | "number"
  | "image"
  | "string-list"
  | "repeater"

export type MasterFieldDefinition = {
  path: string
  label: string
  kind: MasterFieldKind
  section: string
  required?: boolean
  description?: string
  aspectRatio?: string
  children?: MasterFieldDefinition[]
}

export type MasterSectionDefinition = {
  id: string
  label: string
  required: boolean
  enabled: boolean
  layout: string
  purpose: string
}

export type TemplateMasterDefinition = {
  version: 1
  key: TemplateKey
  name: string
  active: boolean
  identity: {
    character: string
    purpose: string
    audience: string
  }
  layout: {
    desktop: string
    mobile: string
    hero: "split" | "profile" | "centered" | "catalog" | "statement" | "gallery"
    sectionOrder: string[]
    sections: MasterSectionDefinition[]
  }
  theme: {
    defaultPreset: PresetThemeKey
    palette: {
      primary: string
      accent: string
      background: string
      text: string
      headerBackground: string
      headerText: string
      cardBackground: string
      footerBackground: string
    }
    typography: {
      heading: string
      body: string
    }
    background: {
      image: string
      overlay: string
      size: "cover" | "contain" | "auto"
      position: string
      repeat: "no-repeat" | "repeat"
    }
  }
  fields: MasterFieldDefinition[]
  media: {
    logo: {
      enabled: boolean
      path: string
      placement: string
      maxWidth: number
      maxHeight: number
      objectFit: "contain"
      preserveAspectRatio: true
      allowCrop: false
    }
    images: Array<{
      path: string
      label: string
      placement: string
      aspectRatio: string
      required: boolean
    }>
  }
  sharedComponents: {
    contact: { enabled: boolean; placement: string; fields: string[] }
    social: { enabled: boolean; placement: string; platforms: string[] }
    maps: { enabled: boolean; placement: string; presentation: string }
    video: { enabled: boolean; placement: string; providers: string[] }
  }
  interactions: string[]
  example: {
    brand: string
    heroImage: string
    visualDescription: string
  }
}

const sharedSocialPlatforms = [
  "instagram",
  "facebook",
  "youtube",
  "tiktok",
  "linkedin",
  "behance",
  "dribbble",
  "website",
]
const sharedLocationFields: MasterFieldDefinition[] = [
  { path: "name", label: "Nama lokasi", kind: "text", section: "contact" },
  { path: "address", label: "Alamat lokasi", kind: "textarea", section: "contact" },
  { path: "googleMapsUrl", label: "Link Google Maps", kind: "url", section: "contact" },
  { path: "embedUrl", label: "Maps Embed URL", kind: "url", section: "contact" },
]
const sharedMarketingFields: MasterFieldDefinition[] = [
  { path: "whatsappMarketing.phone", label: "Nomor WhatsApp Marketing", kind: "phone", section: "contact" },
  { path: "whatsappMarketing.message", label: "Pesan WhatsApp Marketing", kind: "textarea", section: "contact" },
]

export const TEMPLATE_MASTERS: Record<CoreTemplateKey, TemplateMasterDefinition> = {
  "business-profile": {
    version: 1,
    key: "business-profile",
    name: "Business Profile",
    active: true,
    identity: {
      character: "Hangat, tepercaya, dan berorientasi pada cerita usaha.",
      purpose: "Memperkenalkan bisnis, keunggulan, layanan, produk, dan cara menghubungi usaha.",
      audience: "Usaha lokal, jasa profesional, produsen, dan bisnis keluarga.",
    },
    layout: {
      desktop: "Hero split dengan copy di kiri dan foto usaha di kanan; cerita dan manfaat mendahului layanan, produk, lalu kontak.",
      mobile: "Hero ditumpuk, foto memenuhi lebar konten, navigasi section disembunyikan, dan kartu mengikuti satu kolom.",
      hero: "split",
      sectionOrder: ["header", "hero", "about", "benefits", "services", "products", "gallery", "contact", "video"],
      sections: [
        { id: "header", label: "Identitas bisnis", required: true, enabled: true, layout: "brand-left", purpose: "Logo, nama usaha, dan navigasi section." },
        { id: "hero", label: "Hero usaha", required: true, enabled: true, layout: "split-image", purpose: "Headline, ringkasan, CTA, dan foto utama." },
        { id: "about", label: "Cerita usaha", required: true, enabled: true, layout: "editorial", purpose: "Latar belakang dan nilai bisnis." },
        { id: "benefits", label: "Keunggulan", required: false, enabled: true, layout: "benefit-grid", purpose: "Alasan pelanggan memilih usaha." },
        { id: "services", label: "Layanan", required: false, enabled: true, layout: "service-grid", purpose: "Jasa dan cara layanan diberikan." },
        { id: "products", label: "Produk", required: false, enabled: true, layout: "product-grid", purpose: "Produk unggulan dengan foto dan harga." },
        { id: "gallery", label: "Galeri", required: false, enabled: true, layout: "mosaic", purpose: "Foto proses, tempat, atau hasil usaha." },
        { id: "contact", label: "Kontak", required: true, enabled: true, layout: "contact-map", purpose: "Kontak, social media, dan lokasi." },
        { id: "video", label: "Video", required: false, enabled: true, layout: "video-wide", purpose: "Video profil atau proses usaha." },
      ],
    },
    theme: {
      defaultPreset: "light",
      palette: { primary: "#28634C", accent: "#9AAB65", background: "#F7F8F3", text: "#29342E", headerBackground: "#FFFFFF", headerText: "#26372F", cardBackground: "#FFFFFF", footerBackground: "#E9EEE7" },
      typography: { heading: "Georgia, serif", body: "Arial, Helvetica, sans-serif" },
      background: { image: "/themes/light-nature.svg", overlay: "rgba(255, 255, 255, 0.18)", size: "cover", position: "center", repeat: "no-repeat" },
    },
    fields: [
      ...sharedMarketingFields,
      { path: "businessName", label: "Nama bisnis", kind: "text", section: "header", required: true },
      { path: "tagline", label: "Tagline", kind: "text", section: "hero", required: true },
      { path: "headline", label: "Headline", kind: "textarea", section: "hero", required: true },
      { path: "introduction", label: "Ringkasan usaha", kind: "textarea", section: "hero", required: true },
      { path: "aboutTitle", label: "Judul cerita", kind: "text", section: "about", required: true },
      { path: "about", label: "Cerita usaha", kind: "textarea", section: "about", required: true },
      { path: "advantages", label: "Keunggulan", kind: "repeater", section: "benefits", children: [{ path: "title", label: "Keunggulan", kind: "text", section: "benefits" }, { path: "description", label: "Penjelasan", kind: "textarea", section: "benefits" }] },
      { path: "services", label: "Layanan", kind: "repeater", section: "services", children: [{ path: "title", label: "Nama layanan", kind: "text", section: "services" }, { path: "description", label: "Penjelasan", kind: "textarea", section: "services" }, { path: "image", label: "Foto layanan", kind: "image", section: "services", aspectRatio: "4:3" }] },
      { path: "products", label: "Produk", kind: "repeater", section: "products", children: [{ path: "name", label: "Nama produk", kind: "text", section: "products" }, { path: "description", label: "Deskripsi", kind: "textarea", section: "products" }, { path: "price", label: "Harga", kind: "number", section: "products" }, { path: "category", label: "Kategori", kind: "text", section: "products" }, { path: "image", label: "Foto produk", kind: "image", section: "products", aspectRatio: "1:1" }] },
      { path: "gallery", label: "Foto galeri", kind: "string-list", section: "gallery" },
      { path: "images.logo", label: "Logo", kind: "image", section: "header", aspectRatio: "auto" },
      { path: "images.hero", label: "Foto utama", kind: "image", section: "hero", required: true, aspectRatio: "5:4" },
      { path: "contact.name", label: "Nama kontak", kind: "text", section: "contact" },
      { path: "contact.phone", label: "Telepon", kind: "phone", section: "contact" },
      { path: "contact.whatsapp", label: "WhatsApp", kind: "phone", section: "contact" },
      { path: "contact.email", label: "Email", kind: "email", section: "contact" },
      { path: "contact.address", label: "Alamat", kind: "textarea", section: "contact" },
      { path: "contact.whatsappMessage", label: "Pesan WhatsApp Contact", kind: "textarea", section: "contact" },
      { path: "social", label: "Social media", kind: "repeater", section: "contact" },
      { path: "location", label: "Lokasi dan Maps", kind: "repeater", section: "contact", children: sharedLocationFields },
      { path: "video.url", label: "Embed video", kind: "url", section: "video" },
      { path: "video.title", label: "Judul video", kind: "text", section: "video" },
      { path: "video.description", label: "Deskripsi video", kind: "textarea", section: "video" },
      { path: "ctaLabel", label: "Label CTA", kind: "text", section: "hero" },
      { path: "ctaHref", label: "Tujuan CTA", kind: "url", section: "hero" },
    ],
    media: {
      logo: { enabled: true, path: "images.logo", placement: "Header, sejajar dengan nama bisnis", maxWidth: 112, maxHeight: 80, objectFit: "contain", preserveAspectRatio: true, allowCrop: false },
      images: [
        { path: "images.hero", label: "Foto usaha utama", placement: "Sisi kanan hero", aspectRatio: "5:4", required: true },
        { path: "services[].image", label: "Foto layanan", placement: "Kartu layanan", aspectRatio: "4:3", required: false },
        { path: "products[].image", label: "Foto produk", placement: "Kartu produk", aspectRatio: "1:1", required: false },
        { path: "gallery[]", label: "Foto galeri", placement: "Mosaic setelah layanan/produk", aspectRatio: "4:3", required: false },
      ],
    },
    sharedComponents: {
      contact: { enabled: true, placement: "Section penutup dengan detail dan Maps berdampingan", fields: ["name", "phone", "whatsapp", "email", "address", "whatsappMessage"] },
      social: { enabled: true, placement: "Deretan ikon dalam detail kontak", platforms: sharedSocialPlatforms },
      maps: { enabled: true, placement: "Kolom kanan Contact", presentation: "Embed peta dan tautan lokasi" },
      video: { enabled: true, placement: "Section lebar setelah Contact", providers: ["youtube", "vimeo"] },
    },
    interactions: ["CTA hero menuju kontak atau tujuan pemesanan.", "WhatsApp Contact membuka chat dengan pesan awal.", "WhatsApp Marketing dapat tampil sebagai tombol floating bila diaktifkan.", "Navigasi header menuju section yang tersedia."],
    example: { brand: "TPW Tahu Hejo", heroImage: "/template-guides/business-profile/hero-tofu-workshop.webp", visualDescription: "Produsen tahu rumahan dengan foto proses dan produk segar." },
  },
  "digital-menu": {
    version: 1,
    key: "digital-menu",
    name: "Digital Menu",
    active: true,
    identity: {
      character: "Mengundang, mudah dipindai, dan berfokus pada keputusan pemesanan.",
      purpose: "Menampilkan kategori menu, deskripsi, harga, dan jalur pemesanan.",
      audience: "Kafe, restoran, kedai, katering, dan bisnis makanan/minuman.",
    },
    layout: {
      desktop: "Identitas terpusat di atas hero; kategori menu menjadi daftar harga yang ringkas dan mudah dibandingkan.",
      mobile: "Kategori dan item tersusun vertikal, harga tetap mudah dipindai, tombol pesan tetap menonjol.",
      hero: "centered",
      sectionOrder: ["header", "hero", "products", "gallery", "contact", "video"],
      sections: [
        { id: "header", label: "Identitas kedai", required: true, enabled: true, layout: "centered-brand", purpose: "Nama kedai dan navigasi Menu/Kontak." },
        { id: "hero", label: "Hero menu", required: true, enabled: true, layout: "centered", purpose: "Nama, suasana, ringkasan, dan CTA pesan." },
        { id: "products", label: "Kategori dan menu", required: true, enabled: true, layout: "categorized-list", purpose: "Item menu dengan deskripsi, harga, foto, dan penanda favorit." },
        { id: "gallery", label: "Galeri suasana", required: false, enabled: true, layout: "masonry", purpose: "Foto suasana kedai dan penyajian menu." },
        { id: "contact", label: "Pesan dan lokasi", required: true, enabled: true, layout: "contact-map", purpose: "WhatsApp, alamat, social media, dan Maps." },
        { id: "video", label: "Video suasana", required: false, enabled: true, layout: "video-wide", purpose: "Video suasana atau cara penyajian." },
      ],
    },
    theme: {
      defaultPreset: "dark",
      palette: { primary: "#D99A45", accent: "#E6A84E", background: "#171A20", text: "#F0F1F3", headerBackground: "#0D0F13", headerText: "#F5F5F5", cardBackground: "#22262E", footerBackground: "#0D0F13" },
      typography: { heading: "Georgia, serif", body: "Arial, Helvetica, sans-serif" },
      background: { image: "/themes/dark-night.svg", overlay: "rgba(8, 10, 14, 0.32)", size: "cover", position: "center", repeat: "no-repeat" },
    },
    fields: [
      ...sharedMarketingFields,
      { path: "restaurantName", label: "Nama kedai", kind: "text", section: "header", required: true },
      { path: "tagline", label: "Tagline", kind: "text", section: "hero", required: true },
      { path: "introduction", label: "Pengantar menu", kind: "textarea", section: "hero" },
      { path: "categories", label: "Kategori dan item menu", kind: "repeater", section: "products", required: true, children: [{ path: "name", label: "Nama kategori", kind: "text", section: "products" }, { path: "items", label: "Item menu", kind: "repeater", section: "products", children: [{ path: "name", label: "Nama menu", kind: "text", section: "products", required: true }, { path: "description", label: "Deskripsi", kind: "textarea", section: "products" }, { path: "price", label: "Harga", kind: "number", section: "products", required: true }, { path: "image", label: "Foto menu", kind: "image", section: "products", aspectRatio: "4:3" }] }] },
      { path: "gallery", label: "Galeri foto", kind: "string-list", section: "gallery" },
      { path: "images.logo", label: "Logo kedai", kind: "image", section: "header", aspectRatio: "auto" },
      { path: "images.hero", label: "Foto suasana", kind: "image", section: "hero", aspectRatio: "16:9" },
      { path: "contact.whatsapp", label: "WhatsApp pemesanan", kind: "phone", section: "contact", required: true },
      { path: "contact.whatsappMessage", label: "Pesan awal", kind: "textarea", section: "contact" },
      { path: "contact.name", label: "Nama kontak", kind: "text", section: "contact" },
      { path: "contact.address", label: "Alamat kedai", kind: "textarea", section: "contact" },
      { path: "social", label: "Social media", kind: "repeater", section: "contact" },
      { path: "location", label: "Maps", kind: "repeater", section: "contact", children: sharedLocationFields },
      { path: "video.url", label: "Embed video", kind: "url", section: "video" },
      { path: "video.title", label: "Judul video", kind: "text", section: "video" },
      { path: "video.description", label: "Deskripsi video", kind: "textarea", section: "video" },
      { path: "ctaLabel", label: "Label CTA", kind: "text", section: "hero" },
      { path: "ctaHref", label: "Tujuan CTA", kind: "url", section: "hero" },
    ],
    media: {
      logo: { enabled: true, path: "images.logo", placement: "Sebaris dengan nama kedai", maxWidth: 88, maxHeight: 72, objectFit: "contain", preserveAspectRatio: true, allowCrop: false },
      images: [
        { path: "images.hero", label: "Foto suasana kedai", placement: "Hero", aspectRatio: "16:9", required: false },
        { path: "categories[].items[].image", label: "Foto menu", placement: "Di dalam item kategori", aspectRatio: "4:3", required: false },
        { path: "gallery[]", label: "Foto suasana dan sajian", placement: "Galeri setelah daftar menu", aspectRatio: "4:3", required: false },
      ],
    },
    sharedComponents: {
      contact: { enabled: true, placement: "Penutup setelah daftar menu", fields: ["name", "phone", "whatsapp", "email", "address", "whatsappMessage"] },
      social: { enabled: true, placement: "Ikon di dalam Contact", platforms: sharedSocialPlatforms },
      maps: { enabled: true, placement: "Di samping detail pemesanan pada desktop", presentation: "Embed peta dan tautan lokasi" },
      video: { enabled: true, placement: "Setelah Contact", providers: ["youtube", "vimeo"] },
    },
    interactions: ["CTA dan WhatsApp membuka alur pemesanan.", "Kategori menu menjadi jangkar navigasi.", "Item favorit diberi penanda visual.", "Harga ditampilkan dalam format Rupiah."],
    example: { brand: "Kedai Sore", heroImage: "/template-guides/digital-menu/cafe-interior.webp", visualDescription: "Kedai kopi dengan kategori kopi, non-kopi, dan kudapan." },
  },
  "product-catalog": {
    version: 1,
    key: "product-catalog",
    name: "Product Catalog",
    active: true,
    identity: {
      character: "Rapi, berorientasi produk, dan membantu pengunjung membandingkan pilihan.",
      purpose: "Menyajikan kategori, detail, foto, harga, dan cara bertanya atau memesan produk.",
      audience: "Brand retail, produsen, reseller, dan katalog produk tanpa checkout terintegrasi.",
    },
    layout: {
      desktop: "Hero editorial diikuti manfaat ringkas dan grid produk dengan foto dominan.",
      mobile: "Produk menjadi satu kolom dengan foto rasio tetap dan CTA mudah dijangkau.",
      hero: "catalog",
      sectionOrder: ["header", "hero", "benefits", "products", "gallery", "contact", "video"],
      sections: [
        { id: "header", label: "Identitas brand", required: true, enabled: true, layout: "brand-header", purpose: "Logo, nama brand, dan navigasi produk." },
        { id: "hero", label: "Hero katalog", required: true, enabled: true, layout: "editorial", purpose: "Pernyataan brand, ringkasan koleksi, dan CTA." },
        { id: "benefits", label: "Keunggulan", required: false, enabled: true, layout: "benefit-grid", purpose: "Nilai produk atau layanan purna jual." },
        { id: "products", label: "Produk dan kategori", required: true, enabled: true, layout: "product-grid", purpose: "Kartu produk dengan kategori, deskripsi, harga, foto, dan rekomendasi." },
        { id: "gallery", label: "Galeri produk", required: false, enabled: true, layout: "masonry", purpose: "Foto tambahan koleksi dan detail produk." },
        { id: "contact", label: "Pemesanan dan lokasi", required: true, enabled: true, layout: "contact-map", purpose: "Kontak penjualan, social media, dan lokasi." },
        { id: "video", label: "Video produk", required: false, enabled: true, layout: "video-wide", purpose: "Video demonstrasi atau cerita produk." },
      ],
    },
    theme: {
      defaultPreset: "light",
      palette: { primary: "#28634C", accent: "#9AAB65", background: "#F7F8F3", text: "#29342E", headerBackground: "#FFFFFF", headerText: "#26372F", cardBackground: "#FFFFFF", footerBackground: "#E9EEE7" },
      typography: { heading: "Georgia, serif", body: "Arial, Helvetica, sans-serif" },
      background: { image: "/themes/light-nature.svg", overlay: "rgba(255, 255, 255, 0.18)", size: "cover", position: "center", repeat: "no-repeat" },
    },
    fields: [
      ...sharedMarketingFields,
      { path: "brandName", label: "Nama brand", kind: "text", section: "header", required: true },
      { path: "tagline", label: "Tagline", kind: "text", section: "hero", required: true },
      { path: "introduction", label: "Pengantar katalog", kind: "textarea", section: "hero" },
      { path: "advantages", label: "Keunggulan", kind: "repeater", section: "benefits", children: [{ path: "title", label: "Keunggulan", kind: "text", section: "benefits" }, { path: "description", label: "Penjelasan", kind: "textarea", section: "benefits" }] },
      { path: "categories", label: "Kategori produk", kind: "string-list", section: "products" },
      { path: "gallery", label: "Galeri produk", kind: "string-list", section: "gallery" },
      { path: "products", label: "Produk", kind: "repeater", section: "products", required: true, children: [{ path: "name", label: "Nama produk", kind: "text", section: "products", required: true }, { path: "description", label: "Deskripsi", kind: "textarea", section: "products" }, { path: "price", label: "Harga", kind: "number", section: "products" }, { path: "category", label: "Kategori", kind: "text", section: "products" }, { path: "image", label: "Foto produk", kind: "image", section: "products", aspectRatio: "1:1" }] },
      { path: "images.logo", label: "Logo brand", kind: "image", section: "header", aspectRatio: "auto" },
      { path: "images.hero", label: "Foto hero", kind: "image", section: "hero", aspectRatio: "16:9" },
      { path: "contact.whatsapp", label: "WhatsApp pemesanan", kind: "phone", section: "contact" },
      { path: "contact.name", label: "Nama kontak", kind: "text", section: "contact" },
      { path: "contact.email", label: "Email", kind: "email", section: "contact" },
      { path: "contact.address", label: "Alamat", kind: "textarea", section: "contact" },
      { path: "contact.whatsappMessage", label: "Pesan WhatsApp Contact", kind: "textarea", section: "contact" },
      { path: "social", label: "Social media", kind: "repeater", section: "contact" },
      { path: "location", label: "Maps", kind: "repeater", section: "contact", children: sharedLocationFields },
      { path: "video.url", label: "Embed video", kind: "url", section: "video" },
      { path: "video.title", label: "Judul video", kind: "text", section: "video" },
      { path: "video.description", label: "Deskripsi video", kind: "textarea", section: "video" },
      { path: "ctaLabel", label: "Label CTA", kind: "text", section: "hero" },
      { path: "ctaHref", label: "Tujuan CTA", kind: "url", section: "hero" },
    ],
    media: {
      logo: { enabled: true, path: "images.logo", placement: "Header, dekat dengan nama brand", maxWidth: 112, maxHeight: 72, objectFit: "contain", preserveAspectRatio: true, allowCrop: false },
      images: [
        { path: "images.hero", label: "Foto utama koleksi", placement: "Hero", aspectRatio: "16:9", required: false },
        { path: "products[].image", label: "Foto produk", placement: "Kartu katalog", aspectRatio: "1:1", required: false },
        { path: "gallery[]", label: "Foto produk tambahan", placement: "Galeri koleksi", aspectRatio: "4:3", required: false },
      ],
    },
    sharedComponents: {
      contact: { enabled: true, placement: "Setelah katalog produk", fields: ["name", "phone", "whatsapp", "email", "address", "whatsappMessage"] },
      social: { enabled: true, placement: "Ikon dalam Contact", platforms: sharedSocialPlatforms },
      maps: { enabled: true, placement: "Kolom lokasi pada Contact", presentation: "Embed peta dan tautan lokasi" },
      video: { enabled: true, placement: "Setelah Contact", providers: ["youtube", "vimeo"] },
    },
    interactions: ["Kategori membantu pengunjung memahami koleksi.", "CTA mengarahkan pertanyaan/pemesanan ke kontak.", "Produk rekomendasi memiliki penanda.", "Harga memakai format Rupiah."],
    example: { brand: "Sawala Botanika", heroImage: "/template-guides/product-catalog/botanical-unboxing.webp", visualDescription: "Katalog perawatan dengan foto produk bersih dan kategori." },
  },
  "creative-portfolio": {
    version: 1,
    key: "creative-portfolio",
    name: "Creative Portfolio",
    active: true,
    identity: {
      character: "Ekspresif, editorial, dan menempatkan karya sebagai pusat perhatian.",
      purpose: "Menceritakan pendekatan kreatif, memilih karya, dan membuka jalur kolaborasi.",
      audience: "Studio kreatif, desainer, fotografer, ilustrator, dan pekerja kreatif.",
    },
    layout: {
      desktop: "Nama kreator tampil kuat; cerita singkat diikuti pilihan karya asimetris dan detail proyek.",
      mobile: "Judul dan karya diatur satu kolom; jarak dekoratif dihapus agar konten tetap mudah dipindai.",
      hero: "statement",
      sectionOrder: ["header", "hero", "about", "skills", "experience", "projects", "gallery", "contact", "video"],
      sections: [
        { id: "header", label: "Identitas kreator", required: true, enabled: true, layout: "minimal-brand", purpose: "Logo/foto dan nama kreator." },
        { id: "hero", label: "Pernyataan kreatif", required: true, enabled: true, layout: "oversized-statement", purpose: "Nama, bidang, pendekatan, dan CTA kolaborasi." },
        { id: "about", label: "Cerita studio", required: true, enabled: true, layout: "editorial-copy", purpose: "Prinsip dan cara kerja kreator." },
        { id: "skills", label: "Bidang keahlian", required: false, enabled: true, layout: "inline-list", purpose: "Area praktik dan keahlian." },
        { id: "experience", label: "Pengalaman", required: false, enabled: true, layout: "timeline", purpose: "Studio, kolaborasi, atau pengalaman relevan." },
        { id: "projects", label: "Proyek pilihan", required: true, enabled: true, layout: "asymmetric-grid", purpose: "Studi kasus dan karya unggulan." },
        { id: "gallery", label: "Eksplorasi visual", required: false, enabled: true, layout: "masonry", purpose: "Karya tambahan tanpa uraian panjang." },
        { id: "contact", label: "Kolaborasi", required: true, enabled: true, layout: "contact-minimal", purpose: "Kontak dan social media kreator." },
        { id: "video", label: "Video proses", required: false, enabled: true, layout: "video-wide", purpose: "Reel atau dokumentasi proses." },
      ],
    },
    theme: {
      defaultPreset: "colorful",
      palette: { primary: "#D92F3D", accent: "#F04438", background: "#F6D928", text: "#202020", headerBackground: "#171717", headerText: "#FFFFFF", cardBackground: "#FFF9D8", footerBackground: "#171717" },
      typography: { heading: "Arial Black, Arial, sans-serif", body: "Arial, Helvetica, sans-serif" },
      background: { image: "/themes/colorful-energy.svg", overlay: "rgba(255, 221, 35, 0.12)", size: "cover", position: "center", repeat: "no-repeat" },
    },
    fields: [
      ...sharedMarketingFields,
      { path: "creatorName", label: "Nama kreator/studio", kind: "text", section: "header", required: true },
      { path: "profession", label: "Bidang kreatif", kind: "text", section: "header", required: true },
      { path: "tagline", label: "Pernyataan utama", kind: "textarea", section: "hero", required: true },
      { path: "biography", label: "Ringkasan kreator", kind: "textarea", section: "hero" },
      { path: "studioStoryTitle", label: "Judul cerita studio", kind: "text", section: "about", required: true },
      { path: "studioStory", label: "Cerita studio", kind: "textarea", section: "about", required: true },
      { path: "skills", label: "Keahlian", kind: "string-list", section: "skills" },
      { path: "experiences", label: "Pengalaman", kind: "repeater", section: "experience", children: [{ path: "position", label: "Peran", kind: "text", section: "experience" }, { path: "company", label: "Organisasi", kind: "text", section: "experience" }, { path: "period", label: "Periode", kind: "text", section: "experience" }, { path: "description", label: "Deskripsi", kind: "textarea", section: "experience" }] },
      { path: "projects", label: "Proyek pilihan", kind: "repeater", section: "projects", required: true, children: [{ path: "title", label: "Nama proyek", kind: "text", section: "projects", required: true }, { path: "category", label: "Bidang", kind: "text", section: "projects" }, { path: "description", label: "Cerita proyek", kind: "textarea", section: "projects" }, { path: "image", label: "Foto karya", kind: "image", section: "projects", aspectRatio: "4:3" }] },
      { path: "gallery", label: "Galeri tambahan", kind: "string-list", section: "gallery" },
      { path: "images.logo", label: "Logo studio", kind: "image", section: "header", aspectRatio: "auto" },
      { path: "images.hero", label: "Visual hero", kind: "image", section: "hero", aspectRatio: "16:9" },
      { path: "contact.email", label: "Email kolaborasi", kind: "email", section: "contact" },
      { path: "contact.name", label: "Nama kontak", kind: "text", section: "contact" },
      { path: "contact.whatsapp", label: "WhatsApp", kind: "phone", section: "contact" },
      { path: "contact.address", label: "Alamat", kind: "textarea", section: "contact" },
      { path: "contact.whatsappMessage", label: "Pesan WhatsApp Contact", kind: "textarea", section: "contact" },
      { path: "social", label: "Social media", kind: "repeater", section: "contact" },
      { path: "location", label: "Maps", kind: "repeater", section: "contact", children: sharedLocationFields },
      { path: "video.url", label: "Embed video", kind: "url", section: "video" },
      { path: "video.title", label: "Judul video", kind: "text", section: "video" },
      { path: "video.description", label: "Deskripsi video", kind: "textarea", section: "video" },
      { path: "ctaLabel", label: "Label CTA", kind: "text", section: "hero" },
      { path: "ctaHref", label: "Tujuan CTA", kind: "url", section: "hero" },
    ],
    media: {
      logo: { enabled: true, path: "images.logo", placement: "Header minimal", maxWidth: 96, maxHeight: 72, objectFit: "contain", preserveAspectRatio: true, allowCrop: false },
      images: [
        { path: "images.hero", label: "Visual pernyataan", placement: "Hero, setelah teks", aspectRatio: "16:9", required: false },
        { path: "projects[].image", label: "Visual proyek", placement: "Grid karya asimetris", aspectRatio: "4:3", required: false },
        { path: "gallery[]", label: "Eksplorasi visual", placement: "Masonry setelah proyek", aspectRatio: "4:3", required: false },
      ],
    },
    sharedComponents: {
      contact: { enabled: true, placement: "Penutup ringkas untuk kolaborasi", fields: ["name", "email", "phone", "whatsapp", "address", "whatsappMessage"] },
      social: { enabled: true, placement: "Deretan ikon di bagian kontak", platforms: sharedSocialPlatforms },
      maps: { enabled: false, placement: "Tidak ditampilkan secara default", presentation: "Tautan lokasi opsional" },
      video: { enabled: true, placement: "Setelah galeri karya", providers: ["youtube", "vimeo"] },
    },
    interactions: ["Kartu proyek membuka detail/konteks proyek.", "CTA mengarahkan ke email atau kanal kolaborasi.", "Social link membuka profil kreator pada tab baru."],
    example: { brand: "Karsa Studio", heroImage: "/template-guides/creative-portfolio/creative-tools.webp", visualDescription: "Studio desain dengan proyek identitas dan kampanye digital." },
  },
  "personal-cv": {
    version: 1,
    key: "personal-cv",
    name: "Personal CV",
    active: true,
    identity: {
      character: "Profesional, personal, dan terstruktur untuk menunjukkan perjalanan karier.",
      purpose: "Memperkenalkan profil, kemampuan, pengalaman, pendidikan, dan karya seseorang.",
      audience: "Profesional, konsultan, pencari kerja, akademisi, dan pekerja independen.",
    },
    layout: {
      desktop: "Identitas dan foto membangun pengenalan; ringkasan, keahlian, timeline pengalaman, pendidikan, lalu karya.",
      mobile: "Semua bagian menjadi satu kolom, foto profil dibatasi frame, dan urutan timeline tetap kronologis.",
      hero: "profile",
      sectionOrder: ["header", "hero", "about", "skills", "experience", "education", "projects", "gallery", "contact", "video"],
      sections: [
        { id: "header", label: "Identitas profesional", required: true, enabled: true, layout: "profile-header", purpose: "Nama, profesi, dan portrait." },
        { id: "hero", label: "Ringkasan profil", required: true, enabled: true, layout: "profile-intro", purpose: "Headline, bio ringkas, dan CTA kontak." },
        { id: "about", label: "Tentang saya", required: true, enabled: true, layout: "editorial-copy", purpose: "Narasi profesional." },
        { id: "skills", label: "Keahlian", required: false, enabled: true, layout: "skill-list", purpose: "Keahlian utama yang relevan." },
        { id: "experience", label: "Pengalaman", required: false, enabled: true, layout: "timeline", purpose: "Peran, organisasi, periode, dan kontribusi." },
        { id: "education", label: "Pendidikan", required: false, enabled: true, layout: "timeline", purpose: "Institusi, jenjang, dan periode." },
        { id: "projects", label: "Karya pilihan", required: false, enabled: true, layout: "project-grid", purpose: "Portofolio relevan untuk profesi." },
        { id: "gallery", label: "Galeri proses", required: false, enabled: true, layout: "filmstrip", purpose: "Foto kegiatan atau kolaborasi." },
        { id: "contact", label: "Kontak profesional", required: true, enabled: true, layout: "contact-minimal", purpose: "Email, telepon, dan social media profesional." },
        { id: "video", label: "Video profil", required: false, enabled: true, layout: "video-wide", purpose: "Perkenalan atau presentasi profesional." },
      ],
    },
    theme: {
      defaultPreset: "dark",
      palette: { primary: "#D99A45", accent: "#E6A84E", background: "#171A20", text: "#F0F1F3", headerBackground: "#0D0F13", headerText: "#F5F5F5", cardBackground: "#22262E", footerBackground: "#0D0F13" },
      typography: { heading: "Georgia, serif", body: "Arial, Helvetica, sans-serif" },
      background: { image: "/themes/dark-night.svg", overlay: "rgba(8, 10, 14, 0.32)", size: "cover", position: "center", repeat: "no-repeat" },
    },
    fields: [
      ...sharedMarketingFields,
      { path: "fullName", label: "Nama lengkap", kind: "text", section: "header", required: true },
      { path: "profession", label: "Profesi", kind: "text", section: "header", required: true },
      { path: "headline", label: "Headline", kind: "textarea", section: "hero", required: true },
      { path: "biography", label: "Profil profesional", kind: "textarea", section: "about", required: true },
      { path: "skills", label: "Keahlian", kind: "string-list", section: "skills" },
      { path: "experiences", label: "Pengalaman", kind: "repeater", section: "experience", children: [{ path: "position", label: "Posisi", kind: "text", section: "experience" }, { path: "company", label: "Organisasi", kind: "text", section: "experience" }, { path: "period", label: "Periode", kind: "text", section: "experience" }, { path: "description", label: "Kontribusi", kind: "textarea", section: "experience" }] },
      { path: "education", label: "Pendidikan", kind: "repeater", section: "education", children: [{ path: "institution", label: "Institusi", kind: "text", section: "education" }, { path: "degree", label: "Jenjang", kind: "text", section: "education" }, { path: "period", label: "Periode", kind: "text", section: "education" }] },
      { path: "projects", label: "Karya pilihan", kind: "repeater", section: "projects", children: [{ path: "title", label: "Judul karya", kind: "text", section: "projects" }, { path: "category", label: "Bidang", kind: "text", section: "projects" }, { path: "description", label: "Ringkasan", kind: "textarea", section: "projects" }, { path: "image", label: "Foto karya", kind: "image", section: "projects", aspectRatio: "4:3" }] },
      { path: "images.logo", label: "Logo profesional", kind: "image", section: "header", aspectRatio: "auto" },
      { path: "photo", label: "Foto profil", kind: "image", section: "header", required: true, aspectRatio: "1:1" },
      { path: "officePhoto", label: "Foto aktivitas", kind: "image", section: "hero", aspectRatio: "9:16" },
      { path: "gallery", label: "Galeri proses", kind: "string-list", section: "gallery" },
      { path: "contact.email", label: "Email", kind: "email", section: "contact", required: true },
      { path: "contact.name", label: "Nama kontak", kind: "text", section: "contact" },
      { path: "contact.whatsapp", label: "WhatsApp", kind: "phone", section: "contact" },
      { path: "contact.address", label: "Alamat", kind: "textarea", section: "contact" },
      { path: "contact.whatsappMessage", label: "Pesan WhatsApp Contact", kind: "textarea", section: "contact" },
      { path: "contact.phone", label: "Telepon", kind: "phone", section: "contact" },
      { path: "social", label: "Social media", kind: "repeater", section: "contact" },
      { path: "location", label: "Maps", kind: "repeater", section: "contact", children: sharedLocationFields },
      { path: "video.url", label: "Embed video", kind: "url", section: "video" },
      { path: "video.title", label: "Judul video", kind: "text", section: "video" },
      { path: "video.description", label: "Deskripsi video", kind: "textarea", section: "video" },
      { path: "ctaLabel", label: "Label CTA", kind: "text", section: "hero" },
      { path: "ctaHref", label: "Tujuan CTA", kind: "url", section: "hero" },
    ],
    media: {
      logo: { enabled: true, path: "images.logo", placement: "Header, berdampingan dengan portrait/nama", maxWidth: 76, maxHeight: 64, objectFit: "contain", preserveAspectRatio: true, allowCrop: false },
      images: [
        { path: "photo", label: "Portrait", placement: "Header profil", aspectRatio: "1:1", required: true },
        { path: "officePhoto", label: "Foto aktivitas profesional", placement: "Hero", aspectRatio: "9:16", required: false },
        { path: "projects[].image", label: "Visual karya", placement: "Kartu karya", aspectRatio: "4:3", required: false },
      ],
    },
    sharedComponents: {
      contact: { enabled: true, placement: "Penutup CV", fields: ["name", "email", "phone", "website", "whatsapp", "address", "whatsappMessage"] },
      social: { enabled: true, placement: "Ikon social profesional", platforms: sharedSocialPlatforms },
      maps: { enabled: false, placement: "Tidak ditampilkan secara default", presentation: "Lokasi opsional" },
      video: { enabled: true, placement: "Setelah karya pilihan", providers: ["youtube", "vimeo"] },
    },
    interactions: ["Navigasi menuju keahlian, pengalaman, karya, dan kontak.", "CTA membuka email atau kanal profesional.", "Riwayat disajikan berurutan dan mudah dipindai."],
    example: { brand: "Nadia Putri", heroImage: "/template-guides/personal-cv/profile-nadia.webp", visualDescription: "CV product designer dengan pengalaman dan studi kasus." },
  },
}

export const LEGACY_GALLERY_PHOTO_MASTER: TemplateMasterDefinition = {
  version: 1,
  key: "gallery-photo",
  name: "Gallery Photo",
  active: false,
  identity: {
    character: "Visual-first dan minimal.",
    purpose: "Mempertahankan tampilan data website fotografi lama.",
    audience: "Record legacy Gallery Photo yang sudah tersimpan.",
  },
  layout: {
    desktop: "Hero foto lebar dan grid masonry.",
    mobile: "Hero foto full-width dan grid dua kolom.",
    hero: "gallery",
    sectionOrder: ["header", "hero", "gallery", "contact"],
    sections: [
      { id: "header", label: "Identitas fotografer", required: true, enabled: true, layout: "minimal-brand", purpose: "Nama dan profesi." },
      { id: "hero", label: "Foto pembuka", required: true, enabled: true, layout: "wide-image", purpose: "Pengenalan visual." },
      { id: "gallery", label: "Galeri", required: true, enabled: true, layout: "masonry", purpose: "Karya fotografi." },
      { id: "contact", label: "Kontak", required: true, enabled: true, layout: "contact-minimal", purpose: "Kontak fotografer." },
    ],
  },
  theme: {
    defaultPreset: "light",
    palette: { primary: "#28634C", accent: "#9AAB65", background: "#F7F8F3", text: "#29342E", headerBackground: "#FFFFFF", headerText: "#26372F", cardBackground: "#FFFFFF", footerBackground: "#E9EEE7" },
    typography: { heading: "Georgia, serif", body: "Arial, Helvetica, sans-serif" },
    background: { image: "/themes/light-nature.svg", overlay: "rgba(255, 255, 255, 0.18)", size: "cover", position: "center", repeat: "no-repeat" },
  },
  fields: [
    { path: "photographerName", label: "Nama fotografer", kind: "text", section: "header", required: true },
    { path: "profession", label: "Profesi", kind: "text", section: "header" },
    { path: "tagline", label: "Tagline", kind: "text", section: "hero" },
    { path: "biography", label: "Profil", kind: "textarea", section: "hero" },
    { path: "images.hero", label: "Foto hero", kind: "image", section: "hero", aspectRatio: "16:7" },
    { path: "gallery", label: "Foto galeri", kind: "string-list", section: "gallery" },
    { path: "contact", label: "Kontak", kind: "repeater", section: "contact" },
    { path: "social", label: "Social media", kind: "repeater", section: "contact" },
  ],
  media: {
    logo: { enabled: true, path: "images.logo", placement: "Header fotografer", maxWidth: 96, maxHeight: 72, objectFit: "contain", preserveAspectRatio: true, allowCrop: false },
    images: [
      { path: "images.hero", label: "Foto pembuka", placement: "Hero wide", aspectRatio: "16:7", required: true },
      { path: "gallery[]", label: "Foto karya", placement: "Masonry gallery", aspectRatio: "4:3", required: true },
    ],
  },
  sharedComponents: {
    contact: { enabled: true, placement: "Penutup", fields: ["email", "phone", "whatsapp", "address"] },
    social: { enabled: true, placement: "Ikon kontak", platforms: sharedSocialPlatforms },
    maps: { enabled: false, placement: "Tidak digunakan", presentation: "Tautan opsional" },
    video: { enabled: false, placement: "Tidak digunakan", providers: [] },
  },
  interactions: ["Galeri membuka foto dalam komposisi grid.", "CTA mengarah ke kontak/booking."],
  example: { brand: "Studio Fotografi TPW", heroImage: "/template-guides/creative-portfolio/creative-tools.webp", visualDescription: "Legacy gallery yang dipertahankan untuk halaman tersimpan." },
}

export function getTemplateMaster(key: TemplateKey): TemplateMasterDefinition {
  return key === "gallery-photo" ? LEGACY_GALLERY_PHOTO_MASTER : TEMPLATE_MASTERS[key]
}

export function hasCompatibleTemplateMaster(value: unknown, expectedKey: TemplateKey): boolean {
  return !!value
    && typeof value === "object"
    && !Array.isArray(value)
    && (value as Record<string, unknown>).version === 1
    && (value as Record<string, unknown>).key === expectedKey
}

export function getEnabledTemplateMasterFields(master: TemplateMasterDefinition): MasterFieldDefinition[] {
  const enabledSections = new Set(master.layout.sections.filter((section) => section.enabled).map((section) => section.id))
  return master.fields.filter((field) => enabledSections.has(field.section))
}

function mergeMasterValue<T>(base: T, override: unknown): T {
  if (Array.isArray(base)) return (Array.isArray(override) ? override : base) as T
  if (base && typeof base === "object" && override && typeof override === "object" && !Array.isArray(override)) {
    const result = { ...(base as Record<string, unknown>) }
    for (const [key, value] of Object.entries(override as Record<string, unknown>)) {
      result[key] = key in result ? mergeMasterValue(result[key], value) : value
    }
    return result as T
  }
  return (override === undefined ? base : override) as T
}

export function resolveTemplateMaster(
  key: TemplateKey,
  savedMaster: unknown,
): TemplateMasterDefinition {
  const base = getTemplateMaster(key)
  if (!hasCompatibleTemplateMaster(savedMaster, key)) return base
  const merged = mergeMasterValue(base, savedMaster)
  return isTemplateMasterDefinition(merged, key) ? merged : base
}

export function isTemplateMasterDefinition(
  value: unknown,
  expectedKey?: TemplateKey,
): value is TemplateMasterDefinition {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const master = value as Partial<TemplateMasterDefinition>
  if (!(master.version === 1
    && typeof master.key === "string"
    && (!expectedKey || master.key === expectedKey)
    && typeof master.name === "string"
    && typeof master.active === "boolean"
    && !!master.identity
    && typeof master.identity.character === "string"
    && typeof master.identity.purpose === "string"
    && typeof master.identity.audience === "string"
    && !!master.layout
    && typeof master.layout.desktop === "string"
    && typeof master.layout.mobile === "string"
    && Array.isArray(master.layout.sectionOrder)
    && Array.isArray(master.layout.sections)
    && Array.isArray(master.fields)
    && !!master.theme
    && !!master.theme.palette
    && !!master.theme.typography
    && !!master.theme.background
    && !!master.media?.logo
    && Number.isFinite(master.media.logo.maxWidth)
    && Number.isFinite(master.media.logo.maxHeight)
    && master.media.logo.objectFit === "contain"
    && master.media.logo.preserveAspectRatio === true
    && master.media.logo.allowCrop === false
    && Array.isArray(master.media.images)
    && !!master.sharedComponents?.contact
    && Array.isArray(master.sharedComponents.contact.fields)
    && !!master.sharedComponents.social
    && Array.isArray(master.sharedComponents.social.platforms)
    && !!master.sharedComponents.maps
    && typeof master.sharedComponents.maps.placement === "string"
    && !!master.sharedComponents.video
    && Array.isArray(master.sharedComponents.video.providers)
    && Array.isArray(master.interactions)
    && !!master.example
    && typeof master.example.brand === "string"
    && typeof master.example.heroImage === "string"
    && typeof master.example.visualDescription === "string")) return false

  const sectionIds = master.layout.sections.map((section) => section.id)
  if (new Set(sectionIds).size !== sectionIds.length
    || master.layout.sectionOrder.length !== sectionIds.length
    || master.layout.sectionOrder.some((id) => !sectionIds.includes(id))) return false
  if (!master.layout.sections.every((section) =>
    typeof section.id === "string"
    && typeof section.label === "string"
    && typeof section.required === "boolean"
    && typeof section.enabled === "boolean"
    && typeof section.layout === "string"
    && typeof section.purpose === "string")) return false
  if (!master.fields.every((field) =>
    typeof field.path === "string"
    && typeof field.label === "string"
    && typeof field.kind === "string"
    && typeof field.section === "string")) return false
  if (!Object.values(master.theme.palette).every((color) => typeof color === "string")
    || typeof master.theme.typography.heading !== "string"
    || typeof master.theme.typography.body !== "string"
    || typeof master.theme.background.image !== "string"
    || typeof master.theme.background.position !== "string") return false
  if (!master.media.images.every((image) =>
    typeof image.path === "string"
    && typeof image.label === "string"
    && typeof image.placement === "string"
    && typeof image.aspectRatio === "string"
    && typeof image.required === "boolean")) return false
  return true
}

export function cloneTemplateMaster(key: TemplateKey): TemplateMasterDefinition {
  return JSON.parse(JSON.stringify(getTemplateMaster(key))) as TemplateMasterDefinition
}