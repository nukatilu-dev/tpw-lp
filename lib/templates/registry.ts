import { LEGACY_GALLERY_PHOTO_MASTER, TEMPLATE_MASTERS } from "./master"

export const TEMPLATE_DEFINITIONS = [
  {
    key: "business-profile",
    name: "Business Profile",
    description: "Website profil bisnis dan usaha.",
  },
  {
    key: "personal-cv",
    name: "Personal CV",
    description: "Profil profesional dan riwayat pengalaman.",
  },
  {
    key: "digital-menu",
    name: "Digital Menu",
    description: "Menu digital untuk restoran dan kuliner.",
  },
  {
    key: "product-catalog",
    name: "Product Catalog",
    description: "Katalog produk dengan kategori, foto, harga, dan informasi pemesanan.",
  },
  {
    key: "creative-portfolio",
    name: "Creative Portfolio",
    description: "Galeri karya dan proyek kreatif.",
  },
] as const

export type CoreTemplateKey =
  (typeof TEMPLATE_DEFINITIONS)[number]["key"]

export type LegacyTemplateKey = "gallery-photo"
export type TemplateKey = CoreTemplateKey | LegacyTemplateKey

export const LEGACY_TEMPLATE_KEYS: LegacyTemplateKey[] = ["gallery-photo"]

type TemplateDesignSummary = {
  hero: string
  section: string
  cards: string
  gallery: string
  description: string
}

function summarizeMaster(master: typeof TEMPLATE_MASTERS[CoreTemplateKey] | typeof LEGACY_GALLERY_PHOTO_MASTER): TemplateDesignSummary {
  const contentSection = master.layout.sections.find((section) => !["header", "hero", "contact", "video"].includes(section.id))
  const cardsSection = master.layout.sections.find((section) => ["services", "products", "projects", "benefits"].includes(section.id))
  const gallerySection = master.layout.sections.find((section) => section.id === "gallery")
  return {
    hero: master.layout.hero,
    section: contentSection?.layout ?? "default",
    cards: cardsSection?.layout ?? "default",
    gallery: gallerySection?.layout ?? "none",
    description: master.identity.purpose,
  }
}

export const TEMPLATE_DESIGNS: Record<CoreTemplateKey, TemplateDesignSummary> =
  Object.fromEntries(Object.entries(TEMPLATE_MASTERS).map(([key, master]) => [key, summarizeMaster(master)])) as Record<CoreTemplateKey, TemplateDesignSummary>

export const LEGACY_TEMPLATE_DESIGNS: Record<LegacyTemplateKey, TemplateDesignSummary> = {
  "gallery-photo": summarizeMaster(LEGACY_GALLERY_PHOTO_MASTER),
}

export type TemplateContent = Record<string, unknown>

const DEFAULT_CONTENT: Record<TemplateKey, TemplateContent> = {
  "business-profile": {
    businessName: "Nama Bisnis Anda",
    tagline: "Solusi terbaik untuk kebutuhan Anda.",
    headline: "Selamat datang di bisnis kami.",
    introduction:
      "Kami membantu pelanggan mendapatkan produk dan layanan berkualitas.",
    aboutTitle: "Tentang Kami",
    about:
      "Ceritakan sejarah, keunggulan, dan nilai yang ditawarkan bisnis Anda.",
    services: [
      {
        title: "Layanan Pertama",
        description: "Jelaskan layanan utama bisnis Anda.",
      },
    ],
    contact: {
      phone: "",
      whatsapp: "",
      email: "",
      address: "",
    },
    social: {
      facebook: "",
      instagram: "",
      youtube: "",
      tiktok: "",
    },
    images: {
      logo: "",
      product: "",
      background: "",
      hero: "",
    },
    location: { name: "", address: "", googleMapsUrl: "", embedUrl: "" },
    youtubeUrl: "",
    gallery: [],
    theme: {
      primary: "#173f35",
      accent: "#d4a96a",
    },
  },

  "digital-menu": {
    restaurantName: "Nama Restoran",
    tagline: "Rasa yang ingin Anda ingat.",
    introduction: "Selamat datang. Silakan pilih menu favorit Anda.",
    categories: [
      {
        name: "Makanan",
        items: [
          {
            name: "Menu Spesial",
            description: "Deskripsi menu",
            price: 25000,
            image: "",
          },
        ],
      },
      {
        name: "Minuman",
        items: [
          {
            name: "Minuman Segar",
            description: "Deskripsi minuman",
            price: 10000,
            image: "",
          },
        ],
      },
    ],
    gallery: [],
    location: { name: "", address: "", googleMapsUrl: "", embedUrl: "" },
    videoUrl: "",
    social: { instagram: "", facebook: "", tiktok: "" },
    contact: {
      whatsapp: "",
      phone: "",
      email: "",
      address: "",
    },
  },

  "product-catalog": {
    brandName: "Nama Brand",
    tagline: "Temukan produk pilihan Anda.",
    introduction: "Jelajahi koleksi produk kami.",
    categories: ["Semua Produk"],
    products: [
      {
        name: "Produk Contoh",
        description: "Deskripsi produk.",
        price: 50000,
        image: "",
        category: "Semua Produk",
      },
    ],
    gallery: [],
    location: { name: "", address: "", googleMapsUrl: "", embedUrl: "" },
    videoUrl: "",
    social: { instagram: "", facebook: "", youtube: "", tiktok: "" },
    contact: {
      whatsapp: "",
      phone: "",
      email: "",
      address: "",
    },
  },

  "personal-cv": {
    fullName: "Nama Lengkap",
    profession: "Profesi Anda",
    headline: "Halo, saya Nama Anda.",
    biography: "Perkenalkan diri dan perjalanan profesional Anda.",
    skills: ["Keahlian pertama", "Keahlian kedua"],
    experiences: [
      {
        position: "Posisi Pekerjaan",
        company: "Nama Perusahaan",
        period: "2024 - Sekarang",
        description: "Jelaskan tanggung jawab dan pencapaian.",
      },
    ],
    education: [
      {
        institution: "Nama Institusi",
        degree: "Pendidikan",
        period: "2020 - 2024",
      },
    ],
    gallery: [],
    location: { name: "", address: "", googleMapsUrl: "", embedUrl: "" },
    videoUrl: "",
    social: { linkedin: "", instagram: "", youtube: "" },
    contact: {
      email: "",
      phone: "",
      linkedin: "",
    },
  },

  "gallery-photo": {
    photographerName: "Studio Fotografi TPW",
    profession: "Photographer & Visual Storyteller",
    tagline: "Cerita dalam setiap bingkai.",
    biography: "Studio fotografi yang menghadirkan momen, suasana, dan detail melalui seri foto pilihan.",
    images: { logo: "", hero: "" },
    gallery: [],
    collections: [
      { title: "Portrait", description: "Potret manusia dan karakter.", image: "" },
      { title: "Travel", description: "Perjalanan dan suasana lokasi.", image: "" },
      { title: "Documentary", description: "Cerita nyata dalam bingkai.", image: "" },
    ],
    location: { name: "", address: "", googleMapsUrl: "", embedUrl: "" },
    videoUrl: "",
    social: { instagram: "", facebook: "", behance: "" },
    contact: { email: "", phone: "", whatsapp: "", address: "" },
  },

  "creative-portfolio": {
    creatorName: "Nama Kreator",
    profession: "Creative Professional",
    tagline: "Ide menjadi karya.",
    biography: "Ceritakan pendekatan dan perjalanan kreatif Anda.",
    projects: [
      {
        title: "Proyek Pertama",
        category: "Design",
        description: "Deskripsi singkat proyek.",
        image: "",
      },
      {
        title: "Proyek Kedua",
        category: "Creative",
        description: "Deskripsi singkat proyek.",
        image: "",
      },
    ],
    gallery: [],
    location: { name: "", address: "", googleMapsUrl: "", embedUrl: "" },
    videoUrl: "",
    social: { instagram: "", behance: "", dribbble: "", youtube: "" },
    contact: {
      email: "",
      phone: "",
      instagram: "",
    },
  },
}

const NAME_TO_KEY: Record<string, TemplateKey> = {
  "Business Profile": "business-profile",
  "Digital Menu": "digital-menu",
  "Product Catalog": "product-catalog",
  "Gallery Photo": "gallery-photo",
  "Personal CV": "personal-cv",
  "Creative Portfolio": "creative-portfolio",
}

export function getTemplateKey(value: string): TemplateKey | null {
  if (value in DEFAULT_CONTENT) {
    return value as TemplateKey
  }

  return NAME_TO_KEY[value] ?? null
}

export function getTemplateDefinition(key: TemplateKey) {
  return TEMPLATE_DEFINITIONS.find((template) => template.key === key) ?? null
}

export function createTemplateContent(
  key: TemplateKey
): TemplateContent {
  return JSON.parse(JSON.stringify(DEFAULT_CONTENT[key])) as TemplateContent
}
