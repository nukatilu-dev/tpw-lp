import Link from "next/link"
import { GENERAL_HELP, CONTEXT_HELP } from "@/lib/help/content"
import "../dashboard/account.css"

export const dynamic = "force-static"

export default function HelpPage() {
  return (
    <main className="account-shell">
      <header className="account-topbar">
        <Link href="/dashboard">← Kembali ke Dashboard</Link>
        <strong>TPW—LP · PUSAT BANTUAN</strong>
      </header>

      <div className="account-main">
        <div className="account-eyebrow">HELP CENTER</div>
        <h1>Pusat <span>Bantuan.</span></h1>
        <p className="account-lead">
          Panduan penggunaan TPW-LP: membuat website, mengisi konten, mengedit gambar, menerbitkan website,
          mengelola transaksi, referral, dan profil.
        </p>

        <div className="account-links">
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/dashboard/profile">Profil</Link>
          <Link href="/dashboard/membership">Keanggotaan</Link>
          <Link href="/dashboard/referral">Referral Center</Link>
        </div>

        <div className="account-grid">
          {GENERAL_HELP.map((topic) => (
            <section className="account-card" key={topic.id} id={topic.id}>
              <h2>{topic.title}</h2>
              <p>{topic.summary}</p>
              <ol style={{ margin: 0, paddingLeft: 18 }}>
                {topic.steps.map((step, index) => (
                  <li key={index} style={{ fontSize: 12, color: "#c3bdb5", lineHeight: 1.8 }}>{step}</li>
                ))}
              </ol>
            </section>
          ))}
        </div>

        <h2 style={{ marginTop: 26, fontSize: 16 }}>Bantuan per Halaman</h2>
        <div className="account-grid">
          {Object.values(CONTEXT_HELP).map((ctx) => (
            <section className="account-card" key={ctx.id}>
              <span className="account-badge">{ctx.title}</span>
              <p style={{ marginTop: 10 }}>{ctx.body}</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
