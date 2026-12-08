"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import UniversalRenderer from "@/components/templates/universal-renderer"
import { createTemplateContent, type CoreTemplateKey, type TemplateKey } from "@/lib/templates/registry"
import { toUniversalDocument } from "@/lib/templates/universal"
import { getTemplateMaster, resolveTemplateMaster, type TemplateMasterDefinition } from "@/lib/templates/master"
import { THEME_PRESETS } from "@/lib/templates/themes"

const GUIDE_KEYS: CoreTemplateKey[] = [
  "business-profile",
  "personal-cv",
  "digital-menu",
  "product-catalog",
  "creative-portfolio",
]

const GUIDE_NAMES: Record<CoreTemplateKey, string> = {
  "business-profile": "TPW Tahu Hejo",
  "personal-cv": "Nadia Putri",
  "digital-menu": "Kedai Sore",
  "product-catalog": "Sawala Botanika",
  "creative-portfolio": "Karsa Studio",
}

const GUIDE_DESCRIPTIONS: Record<CoreTemplateKey, string> = {
  "business-profile": "Website profil usaha, layanan, dan informasi kontak.",
  "personal-cv": "Website profil personal, pengalaman, dan portofolio diri.",
  "digital-menu": "Menu digital untuk kedai, restoran, dan usaha kuliner.",
  "product-catalog": "Katalog produk dengan kategori, foto, deskripsi, harga, dan kontak pemesanan.",
  "creative-portfolio": "Ruang untuk menampilkan karya dan proyek kreatif.",
}

export function makeGuideContent(key: TemplateKey): Record<string, unknown> {
  const content = createTemplateContent(key) as Record<string, unknown>

  switch (key) {
    case "business-profile":
      Object.assign(content, {
        businessName: "TPW Tahu Hejo",
        tagline: "Dibuat segar setiap pagi di Sukabumi.",
        headline: "Tahu baik, dari kedelai pilihan.",
        introduction: "Tahu lembut dan olahan rumahan yang dibuat teliti, dikirim segar untuk meja keluarga dan usaha kuliner.",
        aboutTitle: "Tentang Tahu Hejo",
        about: "Berawal dari dapur keluarga di Sukabumi, Tahu Hejo mengolah kedelai pilihan setiap hari menjadi tahu dengan tekstur lembut dan rasa bersih. Kami menjaga kebersihan proses, bekerja dalam batch kecil, dan mengantar produk pada hari yang sama agar kesegarannya tetap terasa.",
        advantages: [
          { title: "Kedelai pilihan", description: "Bahan baku dipilih untuk menghasilkan tahu yang lembut dan konsisten." },
          { title: "Dibuat setiap pagi", description: "Produksi batch kecil menjaga kesegaran sebelum pesanan diantar." },
          { title: "Mudah diolah", description: "Tahu segar dan olahan siap melengkapi menu rumah maupun usaha kuliner." },
        ],
        ctaLabel: "Pesan Tahu Hejo",
        ctaHref: "#ue-section-contact",
        images: {
          logo: "/template-guides/business-profile/tahu-hejo-mark.svg",
          hero: "/template-guides/business-profile/hero-tofu-workshop.webp",
        },
        services: [
          { title: "Produksi segar harian", description: "Dibuat dalam batch pagi dengan kedelai pilihan dan proses yang terjaga.", image: "/template-guides/business-profile/artisan-tofu-making.webp" },
          { title: "Pasokan untuk usaha", description: "Paket tahu untuk warung makan, katering, dan kebutuhan keluarga.", image: "/template-guides/business-profile/tofu-frying.webp" },
        ],
        products: [
          { name: "Tahu Putih Lembut", description: "Tekstur halus, cocok untuk sup, tumisan, dan lauk harian.", price: 12000, category: "Tahu Segar", image: "/template-guides/business-profile/tofu-soy-milk-flatlay.webp" },
          { name: "Tahu Goreng Renyah", description: "Potongan tahu berbumbu yang siap disajikan hangat.", price: 18000, category: "Olahan", image: "/template-guides/business-profile/fried-tofu-serving.webp" },
          { name: "Tahu Cabe Hejo", description: "Olahan pedas gurih dengan cabai dan daun bawang segar.", price: 22000, category: "Olahan", image: "/template-guides/business-profile/chili-tofu.webp" },
        ],
        galleryTitle: "Dari dapur kami",
        gallery: [
          "/template-guides/business-profile/tofu-sesame-plate.webp",
          "/template-guides/business-profile/tofu-soy-sauce-plate.webp",
        ],
        contact: { name: "TPW Tahu Hejo", whatsapp: "6281234567890", whatsappMessage: "Halo Tahu Hejo, saya ingin bertanya tentang produk.", address: "Sukabumi, Jawa Barat" },
        whatsappMarketing: { enabled: true, phone: "6281234567890", message: "Halo, saya ingin memesan produk Tahu Hejo." },
        social: { facebook: "https://www.facebook.com/", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/", tiktok: "https://www.tiktok.com/", linkedin: "https://www.linkedin.com/" },
        features: { contact: true, whatsapp: true, whatsappMarketing: true, social: true, location: true, video: true },
        location: { name: "Sukabumi, Jawa Barat", address: "Sukabumi, Jawa Barat", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Sukabumi%2C%20Jawa%20Barat", embedUrl: "" },
        video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs&list=PLSKHjkVB2n0-MYwFHbkHJ2XpyztxOBLaf", title: "Proses Tahu Hejo", description: "Lihat proses produksi dan cerita usaha Tahu Hejo dari Sukabumi." },
      })
      break

    case "personal-cv":
      Object.assign(content, {
        fullName: "Nadia Putri",
        profession: "Product Designer · UX Strategist",
        headline: "Merancang produk digital yang terasa sederhana.",
        biography: "Saya product designer dengan pengalaman enam tahun membantu tim mengubah kebutuhan pengguna menjadi layanan digital yang jelas, inklusif, dan mudah digunakan. Saya bekerja dari riset hingga prototipe dan senang berkolaborasi lintas fungsi.",
        photo: "/template-guides/personal-cv/profile-nadia.webp",
        officePhoto: "/template-guides/personal-cv/project-briefing.webp",
        ctaLabel: "Hubungi Saya",
        ctaHref: "mailto:nadia.putri@example.com",
        skills: ["Riset pengguna", "Interaction design", "Design systems", "Prototyping", "Aksesibilitas", "Facilitasi workshop"],
        experiences: [
          { position: "Senior Product Designer", company: "Nusa Digital", period: "2023 - Sekarang", description: "Memimpin discovery dan desain alur onboarding untuk aplikasi layanan keuangan; menyatukan pola antartim dalam design system bersama." },
          { position: "UX Designer", company: "Ruang Belajar", period: "2020 - 2023", description: "Mendesain pengalaman belajar mobile, menguji prototipe dengan pengajar dan siswa, lalu merapikan alur berdasarkan temuan riset." },
        ],
        education: [
          { institution: "Institut Teknologi Bandung", degree: "S.Ds. Desain Komunikasi Visual", period: "2016 - 2020" },
        ],
        projects: [
          { title: "Onboarding NusaPay", category: "Fintech · Product design", description: "Menyederhanakan pembukaan akun menjadi langkah yang jelas dengan panduan progres dan bahasa yang lebih mudah dipahami.", image: "/template-guides/personal-cv/portfolio-design-board.webp" },
          { title: "Ruang Belajar untuk Pengajar", category: "Edtech · UX research", description: "Merancang alur persiapan kelas dari wawancara pengajar hingga prototipe yang diuji bersama pengguna.", image: "/template-guides/personal-cv/office-story.webp" },
        ],
        galleryTitle: "Proses dan kolaborasi",
        gallery: ["/template-guides/personal-cv/design-review.webp"],
        contact: { name: "Nadia Putri", whatsapp: "6281123456789", whatsappMessage: "Halo Nadia, saya ingin berdiskusi tentang desain produk.", address: "Bandung, Jawa Barat" },
        whatsappMarketing: { enabled: true, phone: "6281123456789", message: "Halo Nadia, saya ingin menghubungi Anda." },
        social: { facebook: "https://www.facebook.com/", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/", tiktok: "https://www.tiktok.com/", linkedin: "https://www.linkedin.com/" },
        features: { contact: true, whatsapp: true, whatsappMarketing: true, social: true, location: true, video: true },
        location: { name: "Bandung, Jawa Barat", address: "Bandung, Jawa Barat", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Bandung%2C%20Jawa%20Barat", embedUrl: "" },
        video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs&list=PLSKHjkVB2n0-MYwFHbkHJ2XpyztxOBLaf", title: "Cara Kerja Nadia", description: "Perkenalan singkat tentang proses riset, kolaborasi, dan desain produk digital." },
      })
      break

    case "digital-menu":
      Object.assign(content, {
        restaurantName: "Kedai Sore",
        tagline: "Seduhan pelan, obrolan panjang.",
        introduction: "Kopi pilihan, minuman segar, dan kudapan rumahan. Semua dibuat untuk menemani jeda di tengah hari.",
        images: { hero: "/template-guides/digital-menu/cafe-interior.webp" },
        categories: [
          {
            name: "Kopi",
            items: [
              {
                name: "Kopi Susu Sore",
                description: "Espresso house blend, susu segar, dan gula aren. Favorit pelanggan.",
                price: 24000,
                image: "/template-guides/digital-menu/latte-art.webp",
                featured: true,
              },
              {
                name: "Americano",
                description: "Double espresso dengan air panas, bersih dengan akhir rasa cokelat.",
                price: 21000,
                image: "/template-guides/digital-menu/americano-cup.webp",
              },
            ],
          },
          {
            name: "Non-Kopi",
            items: [
              {
                name: "Blueberry Yakult Fizz",
                description: "Blueberry, soda ringan, dan citrus untuk teman siang yang segar.",
                price: 23000,
                image: "/template-guides/digital-menu/blueberry-smoothie.webp",
              },
              {
                name: "Teh Melati Dingin",
                description: "Teh melati seduh dingin dengan aroma lembut dan jeruk nipis.",
                price: 18000,
                image: "/template-guides/digital-menu/tea-service.webp",
              },
            ],
          },
          {
            name: "Kudapan",
            items: [
              {
                name: "Carrot Cake Matcha",
                description: "Kue wortel lembut dengan krim matcha dan kacang panggang.",
                price: 29000,
                image: "/template-guides/digital-menu/matcha-carrot-cake.webp",
                featured: true,
              },
              {
                name: "Brownie Cokelat",
                description: "Brownie pekat dengan bagian tengah fudgy, disajikan hangat.",
                price: 26000,
                image: "/template-guides/digital-menu/chocolate-brownie.webp",
              },
            ],
          },
        ],
        ctaLabel: "Pesan Sekarang",
        ctaHref: "#ue-section-contact",
        contact: { name: "Kedai Sore", whatsapp: "6281222233344", whatsappMessage: "Halo Kedai Sore, saya ingin memesan menu.", address: "Jl. Siliwangi, Sukabumi, Jawa Barat" },
        whatsappMarketing: { enabled: true, phone: "6281222233344", message: "Halo Kedai Sore, saya ingin melihat menu hari ini." },
        social: { facebook: "https://www.facebook.com/", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/", tiktok: "https://www.tiktok.com/", linkedin: "https://www.linkedin.com/" },
        features: { contact: true, whatsapp: true, whatsappMarketing: true, social: true, location: true, video: true },
        location: { name: "Kedai Sore, Sukabumi", address: "Jl. Siliwangi, Sukabumi, Jawa Barat", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Jl.%20Siliwangi%2C%20Sukabumi", embedUrl: "" },
        video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs&list=PLSKHjkVB2n0-MYwFHbkHJ2XpyztxOBLaf", title: "Cerita Kedai Sore", description: "Suasana kedai dan racikan yang menemani obrolan di Sukabumi." },
      })
      break

    case "product-catalog":
      Object.assign(content, {
        brandName: "Sawala Botanika",
        tagline: "Perawatan sederhana, bahan yang dipilih dengan saksama.",
        introduction: "Rangkaian perawatan harian berbahan nabati untuk rutinitas yang terasa ringan dan mudah dijaga.",
        images: { hero: "/template-guides/product-catalog/botanical-unboxing.webp" },
        advantages: [
          { title: "Rutinitas yang ringkas", description: "Produk dirancang agar mudah dipadukan ke langkah perawatan harian." },
          { title: "Bahan terpilih", description: "Formula mengutamakan bahan perawatan yang familier dan nyaman digunakan." },
          { title: "Kemasan praktis", description: "Format sederhana untuk penyimpanan dan pemakaian sehari-hari." },
        ],
        categories: ["Wajah", "Rambut", "Perawatan Harian"],
        products: [
          { name: "Paket Ritual Pagi", description: "Pembersih lembut dan pelembap ringan untuk memulai rutinitas harian.", price: 189000, image: "/template-guides/product-catalog/botanical-product-box.webp", category: "Wajah", featured: true },
          { name: "Serum Hidrasi Daun Teh", description: "Serum tekstur ringan dengan sentuhan hidrasi untuk kulit terasa nyaman.", price: 129000, image: "/template-guides/product-catalog/serum-set.webp", category: "Wajah" },
          { name: "Krim Malam Rimpang", description: "Krim malam untuk melembapkan kulit setelah aktivitas sepanjang hari.", price: 145000, image: "/template-guides/product-catalog/natural-skincare.webp", category: "Perawatan Harian" },
          { name: "Balm Serbaguna", description: "Balm praktis untuk bagian kulit yang membutuhkan kelembapan ekstra.", price: 79000, image: "/template-guides/product-catalog/pink-cream-product.webp", category: "Perawatan Harian" },
        ],
        ctaLabel: "Tanya dan Pesan",
        ctaHref: "#ue-section-contact",
        contact: { name: "Sawala Botanika", whatsapp: "6281233344455", whatsappMessage: "Halo Sawala Botanika, saya ingin bertanya tentang produk.", address: "Bandung, Jawa Barat" },
        whatsappMarketing: { enabled: true, phone: "6281233344455", message: "Halo, saya ingin mengetahui rangkaian Sawala Botanika." },
        social: { facebook: "https://www.facebook.com/", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/", tiktok: "https://www.tiktok.com/", linkedin: "https://www.linkedin.com/" },
        features: { contact: true, whatsapp: true, whatsappMarketing: true, social: true, location: true, video: true },
        location: { name: "Bandung, Jawa Barat", address: "Bandung, Jawa Barat", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Bandung%2C%20Jawa%20Barat", embedUrl: "" },
        video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs&list=PLSKHjkVB2n0-MYwFHbkHJ2XpyztxOBLaf", title: "Rutinitas Sawala Botanika", description: "Kenali inspirasi dan langkah sederhana di balik rangkaian perawatan Sawala Botanika." },
      })
      break

    case "gallery-photo":
      Object.assign(content, {
        photographerName: "Studio Fotografi TPW",
        profession: "Wedding · Portrait · Travel Photographer",
        tagline: "Cerita manusia, cahaya, dan perjalanan.",
        biography: "Studio fotografi dengan pendekatan hangat dan dokumenter untuk potret, pernikahan, perjalanan, dan proyek editorial.",
        images: {
          logo: "",
          hero: "/template-guides/creative-portfolio/creative-tools.webp",
        },
        gallery: [
          "/template-guides/creative-portfolio/design-sketch.webp",
          "/template-guides/creative-portfolio/digital-artwork.webp",
          "/template-guides/creative-portfolio/creative-team.webp",
        ],
        ctaLabel: "Lihat Booking",
        ctaHref: "mailto:hello@tpwstudio.my.id",
        social: { instagram: "https://instagram.com/", facebook: "https://facebook.com/", behance: "https://behance.net/" },
        contact: { email: "hello@tpwstudio.my.id", phone: "0812 0000 0000", whatsapp: "0812 0000 0000", address: "Sukabumi, Jawa Barat" },
      })
      break

    case "creative-portfolio":
      Object.assign(content, {
        creatorName: "Karsa Studio",
        profession: "Independent Brand & Digital Design Studio",
        tagline: "Identitas yang punya alasan untuk diingat.",
        biography: "Karsa Studio membantu usaha bertumbuh menemukan bahasa visual yang konsisten, dari strategi merek sampai pengalaman digital.",
        studioStoryTitle: "Riset dulu. Rancang dengan tujuan.",
        studioStory: "Kami adalah studio kecil yang bekerja dekat dengan pemilik usaha dan tim produk. Setiap proyek dimulai dengan memahami orang yang akan menggunakannya, lalu diterjemahkan menjadi sistem visual dan pengalaman yang bisa dipakai sehari-hari.",
        images: { logo: "/template-guides/creative-portfolio/karsa-mark.svg", hero: "/template-guides/creative-portfolio/creative-tools.webp" },
        ctaLabel: "Diskusi Proyek",
        ctaHref: "mailto:halo@karsastudio.example",
        skills: ["Strategi merek", "Identitas visual", "Art direction", "Desain digital", "Prototyping", "Editorial design"],
        experiences: [
          { position: "Brand & Digital Design Studio", company: "Karsa Studio", period: "2021 - Sekarang", description: "Berkolaborasi dengan usaha kuliner, retail, dan tim produk untuk membangun identitas serta sistem digital yang konsisten." },
          { position: "Visual Designer", company: "Ruang Kolektif", period: "2018 - 2021", description: "Mengembangkan kampanye visual, materi editorial, dan aset digital untuk program komunitas dan brand lokal." },
        ],
        projects: [
          { title: "Sambal Pagi", category: "Brand identity · Food", description: "Identitas cerah dan sistem label untuk sambal rumahan yang mulai masuk ke toko lokal.", image: "/template-guides/creative-portfolio/design-sketch.webp" },
          { title: "Ruang Kota", category: "Digital campaign · Community", description: "Seri visual dan halaman kampanye untuk mengajak warga menemukan kembali ruang publik.", image: "/template-guides/creative-portfolio/digital-artwork.webp" },
          { title: "Pasar Minggu", category: "Art direction · Retail", description: "Arah visual dan materi peluncuran untuk pasar produk kreatif dari produsen independen.", image: "/template-guides/creative-portfolio/creative-team.webp" },
        ],
        galleryTitle: "Eksplorasi visual",
        gallery: ["/template-guides/creative-portfolio/design-screen.webp", "/template-guides/creative-portfolio/color-direction-board.webp"],
        contact: { name: "Karsa Studio", whatsapp: "6281244455566", whatsappMessage: "Halo Karsa Studio, saya ingin membicarakan proyek.", address: "Bandung, Jawa Barat" },
        whatsappMarketing: { enabled: true, phone: "6281244455566", message: "Halo Karsa Studio, saya ingin konsultasi proyek." },
        social: { facebook: "https://www.facebook.com/", instagram: "https://www.instagram.com/", youtube: "https://www.youtube.com/", tiktok: "https://www.tiktok.com/", linkedin: "https://www.linkedin.com/" },
        features: { contact: true, whatsapp: true, whatsappMarketing: true, social: true, location: true, video: true },
        location: { name: "Bandung, Jawa Barat", address: "Bandung, Jawa Barat", googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=Bandung%2C%20Jawa%20Barat", embedUrl: "" },
        video: { url: "https://www.youtube.com/watch?v=BaEZ9dzk0Rs&list=PLSKHjkVB2n0-MYwFHbkHJ2XpyztxOBLaf", title: "Ruang Kerja Karsa Studio", description: "Proses riset, arah seni, dan kolaborasi yang membentuk karya Karsa Studio." },
      })
      break
  }

  content.masterTemplateVersion = 3
  return content
}

export function mergeGuideContent(
  defaults: Record<string, unknown>,
  guide: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof guide.masterTemplateVersion !== "number" || guide.masterTemplateVersion < 3) return defaults
  const imageField = /image|photo|logo|hero|cover|gallery/i
  const placeholderText = /^(lorem ipsum|contoh\b|nama (bisnis|brand|restoran|kreator|lengkap|anda)\b|produk contoh\b|proyek pertama\b|deskripsi( menu)?\b|ceritakan\b|jelaskan\b)/i
  const merge = (fallback: unknown, saved: unknown, key: string): unknown => {
    if (Array.isArray(fallback)) {
      if (!Array.isArray(saved) || saved.length === 0) return fallback
      return Array.from({ length: Math.max(fallback.length, saved.length) }, (_, index) =>
        index < saved.length ? merge(fallback[index], saved[index], key) : fallback[index],
      )
    }
    if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) return fallback
      const merged = { ...(fallback as Record<string, unknown>) }
      for (const [field, value] of Object.entries(saved as Record<string, unknown>)) {
        merged[field] = field in merged ? merge(merged[field], value, field) : value
      }
      return merged
    }
    if (typeof fallback === "string") {
      if (typeof saved !== "string" || !saved.trim()) return fallback
      if (placeholderText.test(saved.trim())) return fallback
      if (imageField.test(key) && fallback.startsWith("/") && /^https?:\/\//i.test(saved)) return fallback
      return saved
    }
    return saved ?? fallback
  }
  return merge(defaults, guide, "") as Record<string, unknown>
}

export default function TemplatePreviewGallery({ initialTemplate = "business-profile" }: { initialTemplate?: CoreTemplateKey }) {
  const [selectedGuide, setSelectedGuide] = useState<CoreTemplateKey>(initialTemplate)
  const [masterGuides, setMasterGuides] = useState<Partial<Record<CoreTemplateKey, { content: Record<string, unknown>; master: TemplateMasterDefinition }>>>({})

  useEffect(() => {
    let active = true
    const supabase = createClient()
    void Promise.all(GUIDE_KEYS.map(async (key) => {
      const { data, error } = await supabase
        .from("template_guides")
        .select("content,theme_key")
        .eq("template_key", key)
        .maybeSingle()
      if (error || !data?.content || typeof data.content !== "object" || Array.isArray(data.content)) return null
      const savedContent = { ...(data.content as Record<string, unknown>) }
      const savedMaster = savedContent.masterDefinition
      delete savedContent.masterDefinition
      return {
        key,
        content: savedContent,
        master: resolveTemplateMaster(key, savedMaster),
      }
    })).then((guides) => {
      if (!active) return
      const loaded = guides.filter((guide): guide is NonNullable<typeof guide> => guide !== null)
      setMasterGuides(Object.fromEntries(loaded.map(({ key, content, master }) => [key, { content, master }])) as Partial<Record<CoreTemplateKey, { content: Record<string, unknown>; master: TemplateMasterDefinition }>>)
    })
    return () => { active = false }
  }, [])

  function useSelectedGuide() {
    if (!selectedGuide) return
    // The new universal draft-creation route will consume this guide key.
    window.location.assign(`/dashboard/editor/new?guide=${selectedGuide}`)
  }

  return (
    <main style={{ minHeight: "100vh", padding: "32px 20px 56px", background: "#101114", color: "#f4f4f5" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <header style={{ marginBottom: 24 }}>
          <p style={{ color: "#a1a1aa", margin: "0 0 8px" }}>TPW-LP · WEBSITE GUIDE</p>
          <h1 style={{ fontSize: 32, margin: "0 0 8px" }}>Website seperti apa yang ingin Anda buat?</h1>
          <p style={{ color: "#a1a1aa", margin: 0 }}>
            Pilih contoh yang paling mendekati kebutuhan Anda. Semua isi dan tampilannya dapat disesuaikan nanti.
          </p>
        </header>

        <nav aria-label="Pilih Master Template" style={{ display: "flex", gap: 8, overflowX: "auto", padding: "2px 2px 12px", marginBottom: 10 }}>
          {GUIDE_KEYS.map((key) => <button key={key} type="button" aria-pressed={selectedGuide === key} onClick={() => setSelectedGuide(key)} style={{ flex: "0 0 auto", minHeight: 42, padding: "9px 14px", border: selectedGuide === key ? "1px solid #8bba72" : "1px solid #454750", borderRadius: 7, background: selectedGuide === key ? "#31452b" : "#202127", color: "#fff", fontWeight: 650, cursor: "pointer" }}>{GUIDE_NAMES[key]}</button>)}
        </nav>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 22 }}>
          {[selectedGuide].map((key) => {
            const content = mergeGuideContent(makeGuideContent(key), masterGuides[key]?.content ?? {})
            const master = masterGuides[key]?.master ?? getTemplateMaster(key)
            const document = toUniversalDocument(key, content, master)
            const activeTheme = THEME_PRESETS.find((theme) => theme.key === master.theme.defaultPreset)
            const isSelected = selectedGuide === key

            return (
              <section
                key={key}
                style={{
                  minWidth: 0,
                  overflow: "hidden",
                  border: isSelected ? "2px solid #8bba72" : "1px solid #34363d",
                  borderRadius: 14,
                  background: "#202127",
                  boxShadow: isSelected ? "0 0 0 2px #8bba7233" : "none",
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedGuide(key)}
                  aria-pressed={isSelected}
                  style={{
                    width: "100%",
                    padding: "15px 17px",
                    border: 0,
                    background: "transparent",
                    color: "#fff",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <span style={{ display: "block", color: "#a1a1aa", fontSize: 11, marginBottom: 5 }}>
                    {isSelected ? "GUIDE DIPILIH" : "PILIH GUIDE"}
                  </span>
                  <strong style={{ display: "block", fontSize: 18 }}>{GUIDE_NAMES[key]}</strong>
                  <span style={{ display: "block", color: "#b8bac3", fontSize: 13, marginTop: 5 }}>
                    {GUIDE_DESCRIPTIONS[key]}
                  </span>
                </button>

                <div style={{ padding: "0 12px 12px", background: "#fff", color: "#222" }}>
                  <div style={{ overflow: "visible", borderRadius: 8, pointerEvents: "none" }}>
                    <UniversalRenderer document={document} />
                  </div>
                </div>

                <div style={{ padding: "12px 15px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ color: "#d4d4d8", fontSize: 12 }}>Preset Master: {activeTheme?.name ?? master.theme.defaultPreset}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedGuide(key)}
                    style={{
                      padding: "8px 13px",
                      borderRadius: 8,
                      border: isSelected ? "1px solid #8bba72" : "1px solid #555",
                      background: isSelected ? "#31452b" : "#303139",
                      color: "#fff",
                      cursor: "pointer",
                      fontWeight: 600,
                    }}
                  >
                    {isSelected ? "Terpilih" : "Gunakan Guide"}
                  </button>
                </div>
                {activeTheme && (
                  <div style={{ padding: "7px 15px", background: activeTheme.theme.primary, color: "#fff", fontSize: 11 }}>
                    {activeTheme.description}
                  </div>
                )}
              </section>
            )
          })}
        </div>

        <div style={{ position: "sticky", bottom: 12, marginTop: 24, padding: 14, border: "1px solid #454750", borderRadius: 12, background: "#25272e", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
          <div>
            <strong>{selectedGuide ? `Pilihan: ${GUIDE_NAMES[selectedGuide]}` : "Belum ada Guide dipilih"}</strong>
            <p style={{ margin: "4px 0 0", color: "#a1a1aa", fontSize: 12 }}>
              {selectedGuide ? "Lanjutkan untuk mulai menyesuaikan website Anda." : "Pilih salah satu contoh website terlebih dahulu."}
            </p>
          </div>
          <button
            type="button"
            disabled={!selectedGuide}
            onClick={useSelectedGuide}
            style={{
              padding: "12px 18px",
              border: 0,
              borderRadius: 9,
              background: selectedGuide ? "#8bba72" : "#555",
              color: "#111",
              fontWeight: 700,
              cursor: selectedGuide ? "pointer" : "not-allowed",
            }}
          >
            Lanjutkan ke Editor →
          </button>
        </div>
      </div>
    </main>
  )
}
