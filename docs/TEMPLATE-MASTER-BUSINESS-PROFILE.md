# Template Master Guide: Business Profile

Source basis: `lib/templates/master.ts` (`business-profile`), `components/templates/template-preview-gallery.tsx`, `components/templates/universal-editor.tsx`, `lib/templates/universal.ts`, and `components/templates/universal-renderer.tsx`.

The documented definition is the canonical source Master. Admin can save a valid per-template override in `template_guides`; the current remote database override was not inspected for this document.

## Identity and purpose

- **Name / key:** Business Profile / `business-profile`.
- **Character:** Warm, trustworthy, and centered on the business story.
- **Purpose:** Introduce a business, its advantages, services, products, and contact channels.
- **Audience:** Local businesses, professional services, producers, and family businesses.
- **Default preset / hero:** Light / split hero.

## Page composition

Master order is Header → Hero → Cerita usaha → Keunggulan → Layanan → Produk → Galeri → Kontak → Video. Header and Hero are included here to make the sequence explicit; the table below lists every non-Hero section in that order. The shared renderer adds a TPW-LP footer after the sections. A floating WhatsApp Marketing button is separate from the section sequence and appears only when enabled with a valid phone number.

| Urutan | Section | Fungsi | Field terkait menurut Master |
| --- | --- | --- | --- |
| 1 | Header — Identitas bisnis | Logo, nama usaha, dan navigasi ke Tentang, Layanan, Galeri, dan Kontak. | `businessName` — Nama bisnis; `images.logo` — Logo |
| 2 | Hero usaha | Headline, ringkasan, CTA, dan foto utama usaha. | `tagline` — Tagline; `headline` — Headline; `introduction` — Ringkasan usaha; `ctaLabel` — Label CTA; `ctaHref` — Tujuan CTA; `images.hero` — Foto utama |
| 3 | Cerita usaha (`about`) | Latar belakang dan nilai bisnis. | `aboutTitle` — Judul cerita; `about` — Cerita usaha |
| 4 | Keunggulan (`benefits`) | Alasan pelanggan memilih usaha. | `advantages[]`: `title` — Keunggulan; `description` — Penjelasan |
| 5 | Layanan (`services`) | Jasa dan cara layanan diberikan. | `services[]`: `title` — Nama layanan; `description` — Penjelasan; `image` — Foto layanan (4:3) |
| 6 | Produk (`products`) | Produk unggulan dalam kartu berisi foto dan harga. | `products[]`: `name` — Nama produk; `description` — Deskripsi; `price` — Harga; `category` — Kategori; `image` — Foto produk (1:1) |
| 7 | Galeri (`gallery`) | Foto proses, tempat, atau hasil usaha. | `gallery[]` — Foto galeri (4:3) |
| 8 | Kontak (`contact`) | Detail kontak, social media, dan lokasi/Maps. | `contact.name`, `contact.phone`, `contact.whatsapp`, `contact.email`, `contact.address`; `social`; `location` |
| 9 | Video (`video`) | Video profil atau proses usaha setelah Contact. | `video.url` — Embed video; provider Master: YouTube/Vimeo |

**Section conditions:** The mapper includes Keunggulan and Produk only when their arrays have entries. It includes Galeri when `gallery` has entries, or falls back to `images.product`. Layanan and Contact sections are created by the mapper even if their content is empty; Contact can still be hidden by `features.contact` or the Master shared-component setting. Video is created only when a supported video URL is present and is shown only when the video feature and Master component are enabled.

## Shared elements and media

| Element | Configured behavior | Runtime notes |
| --- | --- | --- |
| Logo | `images.logo`, header; max 112×80, contain, no crop. | Renderer uses the configured logo bounds. |
| Contact | Name, phone, WhatsApp, email, address; closing section with Maps beside details. | Renderer displays supplied values; the visible Editor Contact panel currently exposes name, WhatsApp, address, and WhatsApp message. |
| Social Media | Enabled; Master allows Facebook, Instagram, YouTube, TikTok, LinkedIn, Behance, Dribbble, Website. | Renderer supports these platforms; visible Editor URL controls expose Facebook, Instagram, YouTube, TikTok, LinkedIn. Only populated URLs render. |
| Maps | Enabled; embedded map and location link. | Built from `location`/address and gated by `features.location`. |
| Video | Enabled after Contact; YouTube/Vimeo. | Master schema declares `video.url`; Editor also has title/description controls and Renderer uses them when present. |
| WhatsApp | Contact WhatsApp can open chat with `contact.whatsappMessage`; floating Marketing has its own enabled flag, phone, and message. | Marketing button is not a section. It is gated by `features.whatsappMarketing` and a valid phone. |
| Images | Hero 5:4 required by Master; service images 4:3; product images 1:1; gallery images 4:3. | Image requirements describe the Master; runtime display depends on actual content. |

## Master, Editor, and Renderer

The Admin Template Master stores the definition and example content. The Owner Editor loads `makeGuideContent()` and a compatible saved guide, edits the content object through template-specific controls and live-preview field selection, then calls `toUniversalDocument("business-profile", content)`. The mapper creates Universal sections, applies Master order/layout/theme when a valid `masterDefinition` is present, and the shared `UniversalRenderer` outputs the page used by preview/public rendering.

`fields` is declarative metadata; the Owner Editor does not generate every control by iterating this schema. For this template, dedicated controls exist for services, products, advantages, and gallery; common contact/media controls are separate. The Master’s `location` repeater is represented in the current Editor as individual `location.name`, `location.address`, `location.googleMapsUrl`, and `location.embedUrl` controls. `contact.whatsappMessage`, Marketing fields, and video title/description are supported by the Editor/runtime but are not listed as Master `fields` entries.

Layout tokens (`split-image`, `editorial`, `benefit-grid`, `service-grid`, `product-grid`, `mosaic`, `contact-map`, `video-wide`) are passed to the shared renderer and select existing CSS treatments; there is no separate Business Profile renderer.

## Implementation boundary

Implemented: the Master definition, example guide, section mapping, shared rendering, optional data checks, image ratios/bounds, and the listed common interactions. Not schema-driven: Owner Editor control generation. A remote Admin-saved Master override may differ from the canonical source; its current saved value was not verified here.