# Template Master Guide: Digital Menu

Source basis: `lib/templates/master.ts` (`digital-menu`), `components/templates/template-preview-gallery.tsx`, `components/templates/universal-editor.tsx`, `lib/templates/universal.ts`, and `components/templates/universal-renderer.tsx`.

The documented definition is the canonical source Master. Admin can save a valid per-template override in `template_guides`; the current remote database override was not inspected for this document.

## Identity and purpose

- **Name / key:** Digital Menu / `digital-menu`.
- **Character:** Inviting, scannable, and focused on ordering decisions.
- **Purpose:** Present menu categories, descriptions, prices, and an ordering path.
- **Audience:** Cafes, restaurants, food stalls, caterers, and food/drink businesses.
- **Default preset / hero:** Dark / centered hero.

## Page composition

Master order is Header → Hero → Kategori dan menu → Pesan dan lokasi → Video suasana. The table includes Hero as the sequence anchor; the other rows are the non-Hero sections in order. The shared renderer adds the TPW-LP footer. A floating WhatsApp Marketing button is outside this section order and appears only when enabled with a valid phone number.

| Urutan | Section | Fungsi | Field terkait menurut Master |
| --- | --- | --- | --- |
| 1 | Header — Identitas kedai | Nama kedai and navigation to Menu and Kontak. | `restaurantName` — Nama kedai; `images.logo` — Logo kedai |
| 2 | Hero menu | Kedai name, atmosphere, introduction, and ordering CTA. | `tagline` — Tagline; `introduction` — Pengantar menu; `images.hero` — Foto suasana (16:9); `ctaLabel` — Label CTA; `ctaHref` — Tujuan CTA |
| 3 | Kategori dan menu (`products`) | Categorized item list with description, price, photo, and favorite indicator. | `categories[]`: `name` — Nama kategori; `items[]`: `name` — Nama menu; `description` — Deskripsi; `price` — Harga; `image` — Foto menu (4:3) |
| 4 | Pesan dan lokasi (`contact`) | WhatsApp ordering, address, social media, and Maps. | `contact.whatsapp` — WhatsApp pemesanan; `contact.whatsappMessage` — Pesan awal; `contact.address` — Alamat kedai; `social`; `location` |
| 5 | Video suasana (`video`) | Atmosphere or serving video after Contact. | `video.url` — Embed video; provider Master: YouTube/Vimeo |

**Section conditions:** The mapper always creates the categorized products and Contact sections. Empty `categories` means the products section has no menu items. Video is added only when a supported URL exists, and is subject to the feature and Master enablement checks.

## Shared elements and media

| Element | Configured behavior | Runtime notes |
| --- | --- | --- |
| Logo | `images.logo`, beside the kedai name; max 88×72, contain, no crop. | Renderer uses configured logo bounds. |
| Contact | Phone, WhatsApp, email, address; placed after the menu. | Master schema declares WhatsApp and address. Renderer can display supplied phone/email values too; visible Editor Contact controls currently expose name, WhatsApp, address, and WhatsApp message. |
| Social Media | Enabled; Master allows Facebook, Instagram, YouTube, TikTok, LinkedIn, Behance, Dribbble, Website. | Visible Editor URL controls expose Facebook, Instagram, YouTube, TikTok, LinkedIn. Renderer only shows populated URLs. |
| Maps | Enabled; embedded map and location link beside ordering details on desktop. | Uses the shared `location` object and `features.location`. |
| Video | Enabled after Contact; YouTube/Vimeo. | `video.url` is in Master fields; Editor also exposes video title/description. |
| WhatsApp | Ordering WhatsApp with optional `contact.whatsappMessage`; independent floating Marketing phone/message and toggle. | Menu CTA uses the target in `ctaHref`; floating button is conditional. |
| Menu images | Hero atmosphere photo 16:9; menu item images 4:3. | Images are optional in the Master. |

## Master, Editor, and Renderer

The Admin Template Master stores the definition and example content. The Owner Editor loads `makeGuideContent()` and a compatible saved guide, edits the content object using its fixed category controls and live preview, then calls `toUniversalDocument("digital-menu", content)`. The mapper converts `categories[]` into a Universal `products` section with `mode: "menu"`; `UniversalRenderer` renders each category and its item list. A valid Master supplies section order/layout/theme and shared-component gates.

`fields` describes the intended schema but is not used to generate Owner Editor controls automatically. The Editor has a dedicated nested category/menu field control. In the example seed, menu items also contain `featured`; the Renderer displays a “Favorit” marker for this value, but `featured` is not declared in the Master field children.

Layout token `categorized-list` changes the shared product section into a vertical list. Category navigation and Rupiah price formatting are implemented by the shared renderer; there is no separate Digital Menu renderer.

## Implementation boundary

Implemented: category/item mapping, menu rendering, prices, favorite marker when supplied, contact/social/Maps, optional video, and responsive layout treatment. Not schema-driven: Owner Editor form generation. Current visible Editor Contact controls do not expose phone/email fields despite their presence in `sharedComponents.contact.fields`; the generic Renderer can still show those values if present in content. A remote Admin-saved Master override may differ from the canonical source; its current saved value was not verified here.