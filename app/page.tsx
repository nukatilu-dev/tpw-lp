import Image from "next/image"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Globe2, Layers3, Menu, Sparkles, Zap } from "lucide-react"
import type { CoreTemplateKey } from "@/lib/templates/registry"

const templates = [
  { key: "business-profile", no: "01", name: "Business Profile", type: "THE ESSENTIAL", visual: "profile" },
  { key: "digital-menu", no: "02", name: "Digital Menu", type: "MADE TO ORDER", visual: "menu" },
  { key: "product-catalog", no: "03", name: "Product Catalog", type: "THE COLLECTION", visual: "catalog" },
  { key: "creative-portfolio", no: "04", name: "Creative Portfolio", type: "THE CREATOR", visual: "creative" },
  { key: "personal-cv", no: "05", name: "Personal CV", type: "YOUR NEXT CHAPTER", visual: "cv" },
]

const features = ["Custom domain connection", "Fast, mobile-first design", "Secure hosting included", "Built to grow with you"]

export default async function Home() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const startHref = user ? "/dashboard" : "/register"
  const templateHref = (key: CoreTemplateKey) => {
    const target = `/dashboard/editor/new?template=${key}`
    return user ? target : `/login?next=${encodeURIComponent(target)}`
  }

  return (
    <main>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="TPW home"><Image src="/tpw_new_0.png" alt="" width={32} height={32} className="brand-mark-image"/><span className="brand-name">TPW<span>—LP</span></span></Link>
        <nav className="main-nav" aria-label="Main navigation"><a href="#templates">Templates</a><a href="#plans">Plans</a><a href="#about">About</a></nav>
        <div className="header-actions">
          {user ? (
            <Link href="/dashboard" className="button button-small">Dashboard <ArrowUpRight size={15}/></Link>
          ) : (
            <>
              <Link href="/login" className="login-link">Log in</Link>
              <Link href="/register" className="button button-small">Get started <ArrowUpRight size={15}/></Link>
            </>
          )}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot"/> YOUR BRAND, YOUR SPACE</div>
          <h1>Lending Page Anda.<br/><span className="orange">Identitas</span> Anda.</h1>
          <p className="hero-description">Punya cerita yang layak dikenal. Kami bantu kamu membangun rumah digital yang terasa seperti dirimu—mudah, cepat, dan tanpa ribet.</p>
          <div className="hero-actions"><Link href={startHref} className="button">Get started <ArrowRight size={17}/></Link><a href="#templates" className="text-link">Lihat template <ArrowDown size={15}/></a></div>
          <div className="hero-footnote"><span className="footnote-line"/> MADE FOR YOUR NEXT BIG THING</div>
        </div>
        <div className="hero-art" aria-label="Preview desain landing page"><div className="art-grid"/><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-label">PREVIEW_001 <span>● LIVE</span></div><div className="mock-browser"><div className="browser-bar"><div className="browser-dots"><i/><i/><i/></div><span>namabrand.id</span><span className="browser-menu">•••</span></div><div className="mock-content"><div className="mock-kicker">INDEPENDENT CREATIVE STUDIO</div><div className="mock-title">Make it<br/><em>matter.</em></div><div className="mock-copy">Ide besar pantas punya ruang untuk tumbuh.</div><div className="mock-cta">EXPLORE OUR WORK <ArrowUpRight size={12}/></div><div className="mock-image"><div className="mock-sun"/><span>FORM / FUNCTION</span></div><div className="mock-index">01 — 05</div></div></div><div className="floating-note"><span className="note-icon"><Sparkles size={14}/></span><div><strong>Made for you.</strong><small>Bukan template biasa.</small></div></div><div className="hero-caption">YOUR IDEA <span>→</span> YOUR WEBSITE</div></div>
      </section>
      <div className="ticker" aria-label="Digital presence, designed around you"><div className="ticker-track">DIGITAL PRESENCE <span>✳</span> DESIGNED AROUND YOU <span>✳</span> MADE TO BE REMEMBERED <span>✳</span> DIGITAL PRESENCE <span>✳</span> DESIGNED AROUND YOU <span>✳</span></div></div>

      <section id="about" className="intro section-wrap"><div className="section-tag">01 / WHAT WE DO</div><div className="intro-content"><h2>Good work deserves<br/>a <span className="serif">good address.</span></h2><div className="intro-aside"><p>TPW-LP membantu personal brand dan bisnis punya website sendiri. Pilih tampilan, isi konten, dan kami urus sisanya. Sesederhana itu.</p><a href="#plans" className="text-link">Kenali layanan kami <ArrowRight size={15}/></a></div></div><div className="feature-row">{features.map((item, i) => <div className="feature-item" key={item}><span>0{i+1}</span><p>{item}</p><Check size={15}/></div>)}</div></section>

      <section id="templates" className="templates-section"><div className="section-wrap"><div className="section-top"><div><div className="section-tag">02 / THE STARTING POINT</div><h2>Pick your <span className="serif">canvas.</span></h2></div><p>Ide kamu, fondasi yang tepat.<br/>Pilih titik mulainya.</p></div><div className="template-grid">{templates.map((template) => <Link href={templateHref(template.key as CoreTemplateKey)} className="template-card" key={template.key}><div className={`template-preview ${template.visual}`}><div className="template-ui"><span className="mini-logo">{template.visual === "menu" ? "saji." : template.visual === "cv" ? "A." : template.visual === "catalog" ? "OBJECTS" : template.visual === "creative" ? "STUDIO" : "MONO®"}</span><span className="mini-lines">—　—　☰</span><div className="mini-hero">{template.visual === "menu" ? <><small>SEASONAL MENU</small><b>Good food,<br/>good mood.</b></> : template.visual === "cv" ? <><small>DESIGNER · JAKARTA</small><b>Hi, I&apos;m<br/>Alia.</b></> : template.visual === "catalog" ? <><small>COLLECTION 2025</small><b>Objects<br/>for living.</b></> : template.visual === "creative" ? <><small>SELECTED WORKS</small><b>Ideas in<br/>full color.</b></> : <><small>ARCHITECTURE & INTERIORS</small><b>Space to<br/>be you.</b></>}</div><div className="mini-bottom"><span>DISCOVER MORE ↗</span><span>01 / 05</span></div></div><span className="preview-corner">{template.no}</span></div><div className="template-meta"><div><span>{template.type}</span><h3>{template.name}</h3></div><span className="round-arrow"><ArrowUpRight size={16}/></span></div></Link>)}</div><div className="template-note"><span>*</span> Semua template bisa disesuaikan dengan identitas brand kamu.</div></div></section>

      <section id="plans" className="plans-section section-wrap"><div className="section-tag">03 / FIND YOUR FIT · THE DIFFERENCE</div><div className="plans-heading"><h2>More than a<br/><span className="serif">pretty page.</span></h2><p>Mulai dari landing page reguler, atau tunjukkan pengaruhmu lewat LPF.</p></div><div className="plan-cards"><article className="plan-card regular"><div className="plan-top"><span>01 — FOR EVERYONE</span><Globe2 size={19}/></div><h3>LP <span>Reguler</span></h3><p className="plan-desc">Untuk bisnis, personal brand, dan ide yang siap tampil.</p><div className="price"><span>mulai dari</span><strong>Rp50.000</strong><span>/ bulan</span></div><div className="plan-rule"/><ul><li><Check/>Website milikmu sendiri</li><li><Check/>Bebas pilih paket durasi</li><li><Check/>Tanpa syarat follower</li></ul><Link href={startHref} className="button button-outline">Pilih LP Reguler <ArrowRight/></Link></article><article className="plan-card lpf"><div className="plan-top"><span>02 — FOR THE INFLUENCER</span><Sparkles size={19}/></div><h3>LPF <span>Free</span></h3><p className="plan-desc">Untuk kreator dengan komunitas yang aktif dan bertumbuh.</p><div className="price"><strong>Gratis</strong><span>untuk kreator terpilih</span></div><div className="plan-rule"/><ul><li><Check/>Gratis setelah terverifikasi</li><li><Check/>Minimal 2 akun media sosial</li><li><Check/>Review maksimal 2 × 24 jam</li></ul><Link href={startHref} className="button">Ajukan LPF <ArrowRight/></Link></article></div><div className="pricing-table-wrap"><div className="pricing-title"><span>PAKET LANGGANAN LP REGULER</span><span>NO HIDDEN FEES</span></div><div className="pricing-row pricing-head"><span>DURASI</span><span>HARGA</span><span>HEMAT</span></div><div className="pricing-row"><span>1 bulan</span><strong>Rp50.000</strong><span>—</span></div><div className="pricing-row"><span>3 bulan</span><strong>Rp125.000</strong><span className="saving">Hemat 17%</span></div><div className="pricing-row"><span>6 bulan</span><strong>Rp250.000</strong><span className="saving">Hemat 17%</span></div><div className="plan-footnote">Harga tertera untuk layanan landing page reguler. LPF gratis setelah proses verifikasi.</div></div>
      <div className="compare"><div className="compare-heading"><h3>Dua jalan,<br/><span className="serif">satu tujuan.</span></h3></div><div className="compare-table"><div className="compare-row compare-head"><span>Ketentuan</span><span>LP Reguler</span><span>LPF</span></div><div className="compare-row"><span>Biaya</span><span>Sesuai paket</span><span className="orange">Gratis</span></div><div className="compare-row"><span>Verifikasi</span><span>Standar</span><span>Lebih ketat</span></div><div className="compare-row"><span>Media sosial</span><span>Tidak wajib</span><span>Min. 2 platform</span></div><div className="compare-row"><span>Personal brand</span><span>Tanpa syarat</span><span>Min. 100 pengikut / platform</span></div><div className="compare-row"><span>Bisnis / produk</span><span>Tanpa syarat</span><span>Min. 500 pengikut / platform</span></div><div className="compare-row"><span>Waktu pemeriksaan</span><span>Sesuai proses publikasi</span><span>Maks. 2 × 24 jam</span></div></div></div></section>

      <section className="cta-section"><div className="cta-grid"/><div className="cta-inner"><div className="eyebrow"><span className="eyebrow-dot"/> YOUR NEXT CHAPTER STARTS HERE</div><h2>Let&apos;s make<br/><span className="serif">it yours.</span></h2><Link href={startHref} className="button">Get started <ArrowRight size={17}/></Link><p>Small step. Big presence.</p></div><div className="cta-side">TPW—LP <span>MAKE YOUR MARK ONLINE</span></div></section>
      <footer className="site-footer"><Link href="/" className="brand"><Image src="/tpw_new_0.png" alt="" width={32} height={32} className="brand-mark-image"/><span className="brand-name">TPW<span>—LP</span></span></Link><span>© 2025 TPW-LP. YOUR SPACE ON THE INTERNET.</span><div><a href="#about">Instagram ↗</a><a href="#about">Contact ↗</a></div></footer>
    </main>
  )
}
