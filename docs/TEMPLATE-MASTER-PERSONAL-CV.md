# Template Master Guide: Personal CV

Source basis: `lib/templates/master.ts` (`personal-cv`), `components/templates/template-preview-gallery.tsx`, `components/templates/universal-editor.tsx`, `lib/templates/universal.ts`, and `components/templates/universal-renderer.tsx`.

The documented definition is the canonical source Master. Admin can save a valid per-template override in `template_guides`; the current remote database override was not inspected for this document.

## Identity and purpose

- **Name / key:** Personal CV / `personal-cv`.
- **Character:** Professional, personal, and structured around a career journey.
- **Purpose:** Introduce a person's profile, skills, experience, education, and work.
- **Audience:** Professionals, consultants, job seekers, academics, and independent workers.
- **Default preset / hero:** Dark / profile hero.

## Page composition

Master order is Header → Ringkasan profil → Tentang saya → Keahlian → Pengalaman → Pendidikan → Karya pilihan → Galeri proses → Kontak profesional → Video profil. The table includes Hero as the sequence anchor and lists every non-Hero section in configured order. The shared renderer appends the TPW-LP footer. Floating WhatsApp Marketing is separate and conditional.

| Urutan | Section | Fungsi | Field terkait menurut Master |
| --- | --- | --- | --- |
| 1 | Header — Identitas profesional | Name, profession, portrait according to Master, and logo. | `fullName` — Nama lengkap; `profession` — Profesi; `photo` — Foto profil (1:1, required); `images.logo` — Logo profesional |
| 2 | Ringkasan profil (Hero) | Headline, short bio, profession, activity photo, and contact CTA. | `headline` — Headline; `biography` — Profil profesional (also mapped to Hero introduction); `officePhoto` — Foto aktivitas (16:10); `ctaLabel` — Label CTA; `ctaHref` — Tujuan CTA |
| 3 | Tentang saya (`about`) | Professional narrative. | `biography` — Profil profesional |
| 4 | Keahlian (`skills`) | Relevant primary skills. | `skills[]` — Keahlian |
| 5 | Pengalaman (`experience`) | Role, organization, period, and contribution timeline. | `experiences[]`: `position` — Posisi; `company` — Organisasi; `period` — Periode; `description` — Kontribusi |
| 6 | Pendidikan (`education`) | Institution, degree, and period. | `education[]`: `institution` — Institusi; `degree` — Jenjang; `period` — Periode |
| 7 | Karya pilihan (`projects`) | Professional portfolio items. | `projects[]`: `title` — Judul karya; `category` — Bidang; `description` — Ringkasan; `image` — Foto karya (4:3) |
| 8 | Galeri proses (`gallery`) | Photos of activities or collaboration. | `gallery[]` — Galeri proses |
| 9 | Kontak profesional (`contact`) | Professional contact details and social media. | `contact.email` — Email; `contact.phone` — Telepon; `social`; `location` is a Master field but Maps is disabled by default |
| 10 | Video profil (`video`) | Introduction or professional presentation after selected work. | `video.url` — Embed video; provider Master: YouTube/Vimeo |

**Section conditions:** About, Skills, Experience, and Education are created even when their values are empty; empty lists render without entries. Projects and Gallery are included only when populated. Contact is created but can be hidden by feature/Master policy. Video is appended only when a supported URL exists and video is enabled.

## Shared elements and media

| Element | Configured behavior | Runtime notes |
| --- | --- | --- |
| Logo | `images.logo`, header; max 76×64, contain, no crop. | Logo is mapped and rendered when supplied. |
| Portrait / activity image | Master requires `photo` in the profile header; `officePhoto` is the optional Hero image. | **Gap:** the CV mapper does not pass `photo` into the Universal header and the shared header renderer does not render it. `officePhoto` is mapped as the Hero image. |
| Contact | Master shared fields: email, phone, website. | Renderer can display these values, but the current visible Editor Contact panel exposes name, WhatsApp, address; legacy phone/email/website inputs are hidden. The Master `fields` list does not declare `contact.website`. |
| Social Media | Enabled; Master allows Facebook, Instagram, YouTube, TikTok, LinkedIn, Behance, Dribbble, Website. | Visible Editor URL controls expose Facebook, Instagram, YouTube, TikTok, LinkedIn. |
| Maps | Disabled by default; location is optional. | Mapper suppresses map links/embeds while this Master disables Maps, even if `location` values are present. |
| Video | Enabled after selected work; YouTube/Vimeo. | Master declares `video.url`; Editor also exposes title/description. |
| WhatsApp | Not in the Master `sharedComponents.contact.fields`, but `contact.whatsapp` can be supplied and the shared Renderer supports it. | The common Editor exposes WhatsApp and independent floating WhatsApp Marketing controls. This availability is generic behavior, not a Personal CV Master contact field. |

## Master, Editor, and Renderer

The Admin Template Master stores the definition and example. The Owner Editor loads a guide example and uses fixed CV managers for Skills, Experience, and Education, plus live-preview editing and shared controls. `toUniversalDocument("personal-cv", content)` maps the data into Universal sections; the shared `UniversalRenderer` draws them and applies valid Master ordering, layout, theme, and component gates. Public tenant rendering uses the same mapping/rendering pair.

The Master `fields` metadata does not generate Owner Editor controls. The current mapper uses `fullName`, `profession`, `headline`, `biography`, `officePhoto`, `skills`, `experiences`, `education`, `projects`, `gallery`, contact, and social values. It maps `biography` both to Hero introduction and About description. It does not map `photo` despite its required Master definition/media placement. The Master orders Video last, and the generic mapper can append it when a URL exists.

Layout tokens include `profile-header`, `profile-intro`, `editorial-copy`, `skill-list`, `timeline`, `project-grid`, `filmstrip`, `contact-minimal`, and `video-wide`; these are consumed by the shared renderer's existing styling.

## Implementation boundary

Implemented: CV identity text, Hero/profile content, skills, experience, education, optional projects/gallery/video, contact/social, theme, and layout tokens. Not implemented end-to-end: rendering the required `photo` field. Maps is disabled by default. Some Master Contact fields do not have visible current Editor inputs. A remote Admin-saved Master override may differ from the canonical source; its current saved value was not verified here.