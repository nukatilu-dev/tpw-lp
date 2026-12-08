# Template Master Guide: Creative Portfolio

Source basis: `lib/templates/master.ts` (`creative-portfolio`), `components/templates/template-preview-gallery.tsx`, `components/templates/universal-editor.tsx`, `lib/templates/universal.ts`, and `components/templates/universal-renderer.tsx`.

The documented definition is the canonical source Master. Admin can save a valid per-template override in `template_guides`; the current remote database override was not inspected for this document.

## Identity and purpose

- **Name / key:** Creative Portfolio / `creative-portfolio`.
- **Character:** Expressive and editorial, with work at the center.
- **Purpose:** Explain a creative approach, select work, and open a path to collaboration.
- **Audience:** Creative studios, designers, photographers, illustrators, and creative professionals.
- **Default preset / hero:** Colorful / statement hero.

## Page composition

Master order is Header → Pernyataan kreatif → Cerita studio → Bidang keahlian → Pengalaman → Proyek pilihan → Eksplorasi visual → Kolaborasi → Video proses. The table includes Hero as the sequence anchor and lists every non-Hero section in its configured order. The shared renderer appends the TPW-LP footer; floating WhatsApp Marketing is separate and conditional.

| Urutan | Section | Fungsi | Field terkait menurut Master |
| --- | --- | --- | --- |
| 1 | Header — Identitas kreator | Logo and creator/studio name; navigation to story, skills, experience, projects, contact. | `creatorName` — Nama kreator/studio; `profession` — Bidang kreatif; `images.logo` — Logo studio |
| 2 | Pernyataan kreatif (Hero) | Creator name, creative statement, short introduction, hero visual, collaboration CTA. | `tagline` — Pernyataan utama; `biography` — Ringkasan kreator; `images.hero` — Visual hero (16:9); `ctaLabel` — Label CTA; `ctaHref` — Tujuan CTA |
| 3 | Cerita studio (`about`) | Principles and working approach. | `studioStoryTitle` — Judul cerita studio; `studioStory` — Cerita studio |
| 4 | Bidang keahlian (`skills`) | Areas of practice and skills. | `skills[]` — Keahlian |
| 5 | Pengalaman (`experience`) | Studios, collaborations, and relevant experience. | `experiences[]`: `position` — Peran; `company` — Organisasi; `period` — Periode; `description` — Deskripsi |
| 6 | Proyek pilihan (`projects`) | Featured projects and case studies. | `projects[]`: `title` — Nama proyek; `category` — Bidang; `description` — Cerita proyek; `image` — Foto karya (4:3) |
| 7 | Eksplorasi visual (`gallery`) | Additional visual work without long descriptions. | `gallery[]` — Galeri tambahan (4:3) |
| 8 | Kolaborasi (`contact`) | Creator contact and social media. | `contact.email` — Email kolaborasi; `contact.whatsapp` — WhatsApp; `social` |
| 9 | Video proses (`video`) | Reel or process documentation after the work gallery. | `video.url` — Embed video; provider Master: YouTube/Vimeo |

**Section conditions:** About and Projects are always mapped; Skills, Experience, and Gallery are mapped only when their arrays contain entries. Contact is mapped and can be hidden by the contact feature/Master policy. Video is conditional on a supplied URL and enabled feature/Master component.

## Shared elements and media

| Element | Configured behavior | Runtime notes |
| --- | --- | --- |
| Logo | `images.logo`, minimal header; max 96×72, contain, no crop. | The header renderer displays the logo and creator name; no standalone `photo` field is declared in this Master. |
| Contact | Email, phone, WhatsApp; minimal collaboration close. | Master fields explicitly declare email and WhatsApp. Generic Editor Contact controls expose name/WhatsApp/address; Renderer can display supplied email/phone/address values. |
| Social Media | Enabled; Master allows Facebook, Instagram, YouTube, TikTok, LinkedIn, Behance, Dribbble, Website. | Visible Editor URL controls expose Facebook, Instagram, YouTube, TikTok, LinkedIn. |
| Maps | Disabled by default; location link described as optional. | With this Master, the mapper suppresses map embed/link even if location data exists. |
| Video | Enabled after gallery; YouTube/Vimeo. | Master declares `video.url`; Editor also exposes video title/description. |
| WhatsApp | Contact WhatsApp can open a prefilled chat; separate floating Marketing control exists. | Marketing appears only when enabled with a valid phone. |
| Portfolio images | Hero 16:9, project images 4:3, gallery images 4:3. | Ratios are supplied by Master media definitions to the shared renderer. |

## Master, Editor, and Renderer

The Admin Template Master stores the definition and example content. The Owner Editor loads guide content, uses fixed controls for story and projects plus the live preview, and creates a Universal document with `toUniversalDocument("creative-portfolio", content)`. The mapper creates Header, Hero, About, optional Skills/Experience, Projects, optional Gallery, Contact, and optional Video. The shared `UniversalRenderer` renders those sections and applies Master order/layout/theme when a valid Master is supplied. The public tenant path uses the same mapper/renderer pair.

The Owner Editor does not build its form by iterating `master.fields`. In the Master, `skills` is a string list and `experiences`/`projects` are repeaters; the Owner Editor has generic structured controls for those values and explicit text controls for the studio story. `contact.name` and `contact.address` can be present in the example/runtime content although they are not listed in this template's Master fields. The Master allows eight social platforms, while the visible Editor exposes five URL inputs.

Layout tokens include `minimal-brand`, `oversized-statement`, `editorial-copy`, `inline-list`, `timeline`, `asymmetric-grid`, `masonry`, `contact-minimal`, and `video-wide`. They are style/layout inputs to the shared renderer, not separate template components.

## Implementation boundary

Implemented: story, skills, experiences, projects, gallery, contact/social, optional video, theme and layout tokens. Maps is explicitly disabled by the canonical Master. Contact values beyond the schema may render if present, but not all are exposed in the visible Editor. Not schema-driven: Owner Editor control generation. A remote Admin-saved Master override may differ from the canonical source; its current saved value was not verified here.