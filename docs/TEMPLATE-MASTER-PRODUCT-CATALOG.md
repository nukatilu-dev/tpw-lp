# Template Master Guide: Product Catalog

Source basis: `lib/templates/master.ts` (`product-catalog`), `components/templates/template-preview-gallery.tsx`, `components/templates/universal-editor.tsx`, `lib/templates/universal.ts`, and `components/templates/universal-renderer.tsx`.

The documented definition is the canonical source Master. Admin can save a valid per-template override in `template_guides`; the current remote database override was not inspected for this document.

## Identity and purpose

- **Name / key:** Product Catalog / `product-catalog`.
- **Character:** Organized, product-focused, and designed to help visitors compare options.
- **Purpose:** Present product categories, details, images, prices, and a way to ask or order.
- **Audience:** Retail brands, producers, resellers, and catalogs without integrated checkout.
- **Default preset / hero:** Light / catalog hero.

## Page composition

Master order is Header → Hero → Keunggulan → Produk dan kategori → Pemesanan dan lokasi → Video produk. The table includes Hero as the sequence anchor; the remaining rows are all non-Hero sections in order. The shared renderer adds the TPW-LP footer. Floating WhatsApp Marketing, when enabled and supplied with a valid phone number, is outside this sequence.

| Urutan | Section | Fungsi | Field terkait menurut Master |
| --- | --- | --- | --- |
| 1 | Header — Identitas brand | Logo, brand name, navigation to Produk and Kontak. | `brandName` — Nama brand; `images.logo` — Logo brand |
| 2 | Hero katalog | Brand statement, collection introduction, and CTA. | `tagline` — Tagline; `introduction` — Pengantar katalog; `images.hero` — Foto hero (16:9); `ctaLabel` — Label CTA; `ctaHref` — Tujuan CTA |
| 3 | Keunggulan (`benefits`) | Product value or after-sales benefits. | `advantages[]`: `title` — Keunggulan; `description` — Penjelasan |
| 4 | Produk dan kategori (`products`) | Product cards with category, description, price, image, and recommendation indicator. | `categories[]` — Kategori produk; `products[]`: `name` — Nama produk; `description` — Deskripsi; `price` — Harga; `category` — Kategori; `image` — Foto produk (1:1) |
| 5 | Pemesanan dan lokasi (`contact`) | Sales contact, social media, and location. | `contact.whatsapp` — WhatsApp pemesanan; `contact.email` — Email; `contact.address` — Alamat; `social`; `location` |
| 6 | Video produk (`video`) | Product demonstration or product story after Contact. | `video.url` — Embed video; provider Master: YouTube/Vimeo |

**Section conditions:** Keunggulan is created only when `advantages` has entries. Produk and Contact sections are always created by the mapper, even if their lists are empty. Video appears only when a supported video URL exists and video is enabled by feature/Master settings.

## Shared elements and media

| Element | Configured behavior | Runtime notes |
| --- | --- | --- |
| Logo | `images.logo`, near the brand name; max 112×72, contain, no crop. | Renderer uses configured logo bounds. |
| Contact | Phone, WhatsApp, email, address; placed after the catalog. | Schema explicitly declares WhatsApp, email, and address. The visible Editor Contact panel exposes name, WhatsApp, address, and WhatsApp message; other values may still be rendered if present in content. |
| Social Media | Enabled; Master allows Facebook, Instagram, YouTube, TikTok, LinkedIn, Behance, Dribbble, Website. | Visible Editor URL controls expose Facebook, Instagram, YouTube, TikTok, LinkedIn. |
| Maps | Enabled in Contact, embedded map and location link. | Uses `location` and `features.location`. |
| Video | Enabled after Contact; YouTube/Vimeo. | Master declares `video.url`; Editor also has title/description controls. |
| WhatsApp | WhatsApp pemesanan, plus optional floating Marketing number/message. | Contact message and floating Marketing are distinct fields/behaviors. |
| Product images | Hero image 16:9; each product image 1:1. | Product images are optional in the Master. |

## Master, Editor, and Renderer

The Admin Template Master stores a definition and example content. The Owner Editor loads the guide example and edits the content object through fixed product-catalog controls and live preview; the mapper `toUniversalDocument("product-catalog", content)` produces Universal sections, and the shared `UniversalRenderer` renders them. A valid Master supplies order, layout tokens, theme, media bounds, and shared-component policy. The public tenant route also maps the saved content through this same Universal pair.

`fields` is declarative and does not automatically generate Editor controls. The Editor has explicit controls for `advantages`, `categories`, and `products`. The Master declares `categories` as a string list, but the catalog Renderer consumes product records and displays each `products[].category`; it does not render the standalone string list as separate category groups. The example seed also has `products[].featured`, which the Renderer can show as a recommendation badge, but `featured` is not declared in the Master fields.

Layout token `product-grid` controls the card grid in the shared Renderer. There is no separate Product Catalog renderer or integrated checkout defined by this Master.

## Implementation boundary

Implemented: product records, product category labels, price formatting, images, advantages, contact/social/Maps, optional video, and layout treatment. Not implemented as separate catalog group headings: the `categories` string-list field. Not schema-driven: Owner Editor control generation. A remote Admin-saved Master override may differ from the canonical source; its current saved value was not verified here.