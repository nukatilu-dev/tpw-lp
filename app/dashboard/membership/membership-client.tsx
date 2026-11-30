"use client"

import { useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import HelpFab from "@/components/help/help-fab"
import HelpTip from "@/components/help/tooltip"

type Social = {
  id: string
  platform: string
  url: string
  handle: string | null
  verified: boolean
  locked: boolean
}

type Application = {
  id: string
  status: string
  note: string | null
  decision_note: string | null
  created_at: string
  reviewed_at: string | null
}

type Props = {
  membership: { type: string; status: string; rate: number }
  requirements: { minSocials: number; minFollowers: number }
  socials: Social[]
  applications: Application[]
}

const PLATFORMS = ["Instagram", "Facebook", "TikTok", "YouTube", "LinkedIn", "Behance", "Website"]

type Row = { platform: string; url: string; handle: string }

const statusLabel: Record<string, string> = {
  pending: "Menunggu pemeriksaan Admin",
  approved: "Disetujui",
  rejected: "Ditolak",
}

export default function MembershipClient({ membership, requirements, socials, applications }: Props) {
  const isLpf = membership.type === "lpf"
  const pending = applications.find((a) => a.status === "pending")
  const [rows, setRows] = useState<Row[]>(() => {
    const base = socials.length
      ? socials.map((s) => ({ platform: s.platform, url: s.url, handle: s.handle || "" }))
      : Array.from({ length: requirements.minSocials }, () => ({ platform: "Instagram", url: "", handle: "" }))
    return base
  })
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")

  function updateRow(index: number, patch: Partial<Row>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  function addRow() {
    setRows((current) => [...current, { platform: "Instagram", url: "", handle: "" }])
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, i) => i !== index))
  }

  async function submit() {
    const filled = rows
      .map((row) => ({
        platform: row.platform.toLowerCase(),
        url: row.url.trim(),
        handle: row.handle.trim(),
      }))
      .filter((row) => row.url)

    if (filled.length < requirements.minSocials) {
      setNotice(`Isi minimal ${requirements.minSocials} akun media sosial dengan tautan lengkap.`)
      return
    }

    setBusy(true)
    setNotice("Mengirim pengajuan LPF...")
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("submit_lpf_application", {
        p_socials: filled,
        p_note: note.trim() || null,
      })
      if (error) throw error
      setNotice("Pengajuan LPF terkirim. Admin akan memeriksa kelayakan akun Anda.")
      window.setTimeout(() => window.location.reload(), 1200)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengirim pengajuan LPF.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="account-shell">
      <header className="account-topbar">
        <Link href="/dashboard">← Kembali ke Dashboard</Link>
        <strong>TPW—LP · KEANGGOTAAN</strong>
      </header>

      <div className="account-main">
        <div className="account-eyebrow">MEMBERSHIP</div>
        <h1>Keanggotaan <span>LP / LPF.</span></h1>
        <p className="account-lead">
          LP adalah keanggotaan reguler dengan komisi 20%. LPF gratis bersyarat dengan komisi 30%
          dan media sosial terverifikasi yang terkunci pada website.
        </p>

        <div className="account-links">
          <Link href="/dashboard/profile">Profil</Link>
          <Link href="/dashboard/referral">Referral Center</Link>
          <Link href="/help">Pusat Bantuan</Link>
        </div>

        {notice && <div className="account-notice" role="status">{notice}</div>}

        <div className="account-grid">
          <section className="account-card">
            <h2>Status Keanggotaan</h2>
            <p>Jenis keanggotaan Anda saat ini.</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <span className={`account-badge ${isLpf ? "lpf" : "lp"}`}>{isLpf ? "LPF — FREE" : "LP — REGULER"}</span>
              <span className="account-badge">Komisi {Math.round(membership.rate * 100)}%</span>
              <span className="account-badge">{membership.status}</span>
            </div>

            <div style={{ marginTop: 16 }}>
              <h2 style={{ fontSize: 13 }}>Riwayat Pengajuan</h2>
              {applications.length === 0 ? (
                <p style={{ marginTop: 8 }}>Belum ada pengajuan LPF.</p>
              ) : (
                <div className="account-list">
                  {applications.map((app) => (
                    <div className="account-list-item" key={app.id}>
                      <div>
                        <strong>{statusLabel[app.status] || app.status}</strong>
                        <small>
                          Diajukan {new Date(app.created_at).toLocaleDateString("id-ID")}
                          {app.reviewed_at ? ` · diperiksa ${new Date(app.reviewed_at).toLocaleDateString("id-ID")}` : ""}
                        </small>
                        {app.decision_note && <small>Catatan: {app.decision_note}</small>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="account-card">
            <h2>
              Akun Media Sosial{" "}
              <HelpTip text={isLpf ? "Akun terverifikasi terkunci dan wajib tampil pada website." : "Tambahkan minimal dua akun untuk mengajukan LPF."} />
            </h2>
            {socials.length === 0 ? (
              <p>Belum ada akun media sosial terdaftar.</p>
            ) : (
              <div className="account-list">
                {socials.map((social) => (
                  <div className="account-list-item" key={social.id}>
                    <div>
                      <strong>{social.platform}</strong>
                      <a href={social.url} target="_blank" rel="noreferrer">{social.url}</a>
                    </div>
                    <span className={`account-badge ${social.locked ? "lpf" : ""}`}>
                      {social.locked ? "Terkunci · Terverifikasi" : "Belum terverifikasi"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {isLpf ? (
          <section className="account-card" style={{ marginTop: 16 }}>
            <h2>Persyaratan Media Sosial LPF</h2>
            <p>
              Akun media sosial yang telah diverifikasi bersifat wajib dan terkunci pada website Anda.
              Untuk mengubah tautan, ajukan kembali verifikasi melalui Admin.
            </p>
          </section>
        ) : pending ? (
          <section className="account-card" style={{ marginTop: 16 }}>
            <h2>Pengajuan Sedang Diperiksa</h2>
            <p>Pengajuan LPF Anda sedang diperiksa Admin. Anda akan melihat statusnya pada riwayat di atas.</p>
          </section>
        ) : (
          <section className="account-card" style={{ marginTop: 16 }}>
            <h2>Ajukan Keanggotaan LPF</h2>
            <p>
              Sertakan minimal {requirements.minSocials} akun media sosial milik Anda. Admin akan memeriksa identitas
              dan kelayakan sebelum menyetujui.
            </p>

            <div className="account-list">
              {rows.map((row, index) => (
                <div key={index}>
                  <div className="account-row">
                    <label className="account-field">
                      <span>Platform</span>
                      <select value={row.platform} onChange={(e) => updateRow(index, { platform: e.target.value })}>
                        {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </label>
                    <label className="account-field">
                      <span>Nama akun / handle</span>
                      <input value={row.handle} onChange={(e) => updateRow(index, { handle: e.target.value })} placeholder="@akun" />
                    </label>
                  </div>
                  <label className="account-field">
                    <span>Tautan akun</span>
                    <input value={row.url} onChange={(e) => updateRow(index, { url: e.target.value })} placeholder="https://" />
                  </label>
                  {rows.length > requirements.minSocials && (
                    <button type="button" className="account-button ghost" onClick={() => removeRow(index)}>Hapus akun</button>
                  )}
                </div>
              ))}
            </div>

            <div className="account-actions">
              <button type="button" className="account-button ghost" disabled={busy} onClick={addRow}>＋ Tambah akun</button>
            </div>

            <label className="account-field" style={{ marginTop: 6 }}>
              <span>Catatan (opsional)</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Informasi tambahan untuk Admin" />
            </label>

            <div className="account-actions">
              <button type="button" className="account-button" disabled={busy} onClick={() => void submit()}>
                {busy ? "Mengirim..." : "Ajukan LPF"}
              </button>
            </div>
          </section>
        )}
      </div>

      <HelpFab context="membership" />
    </main>
  )
}
