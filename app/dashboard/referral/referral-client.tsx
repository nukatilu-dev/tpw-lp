"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import HelpFab from "@/components/help/help-fab"
import HelpTip from "@/components/help/tooltip"
import { getLandingPageHostname } from "@/lib/domain"

type Commission = {
  id: string
  order_id: string
  commission_type: string
  rate: number
  base_amount: number
  commission_amount: number
  status: string
  created_at: string
  paid_at: string | null
}

type Payout = {
  id: string
  amount: number
  method: string
  destination: string
  holder: string | null
  status: string
  note: string | null
  created_at: string
  processed_at: string | null
}

type Props = {
  membership: { type: string; rate: number }
  overview: { code: string; referredCount: number; total: number; available: number; pending: number; paid: number }
  commissions: Commission[]
  attributions: { referred_user_id: string; referral_code: string; created_at: string }[]
  payouts: Payout[]
  pages: { id: string; title: string; slug: string | null; domain_type: string; status: string }[]
}

const idr = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value)

export default function ReferralClient({ membership, overview, commissions, attributions, payouts, pages }: Props) {
  const [origin, setOrigin] = useState("")
  const [copied, setCopied] = useState("")
  const [notice, setNotice] = useState("")
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState("DANA")
  const [destination, setDestination] = useState("")
  const [holder, setHolder] = useState("")
  const [busy, setBusy] = useState(false)
  const payoutRequestKey = useRef<string | null>(null)

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const code = overview.code || ""
  const referralLink = code ? `${origin}/register?ref=${code}` : ""

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      window.setTimeout(() => setCopied(""), 1800)
    } catch {
      setNotice("Salin manual: " + value)
    }
    return undefined
  }

  async function requestPayout() {
    const value = Number(amount)
    if (!value || value <= 0) {
      setNotice("Masukkan nominal pencairan yang valid.")
      return
    }
    if (!destination.trim()) {
      setNotice("Isi nomor tujuan pencairan.")
      return
    }
    setBusy(true)
    setNotice("Mengirim permintaan pencairan...")
    try {
      const supabase = createClient()
      const storageKey = "tpw-lp:payout-request-key"
      let requestKey = payoutRequestKey.current
      if (!requestKey) {
        try {
          requestKey = window.localStorage.getItem(storageKey)
        } catch {
          // Keep the workflow available when browser storage is disabled.
        }
      }
      if (!requestKey || !/^[0-9a-f-]{36}$/i.test(requestKey)) {
        requestKey = window.crypto.randomUUID()
      }
      payoutRequestKey.current = requestKey
      try {
        window.localStorage.setItem(storageKey, requestKey)
      } catch {
        // The in-memory key still makes retries idempotent until navigation.
      }
      const { error } = await supabase.rpc("request_payout", {
        p_amount: value,
        p_method: method,
        p_destination: destination.trim(),
        p_holder: holder.trim() || null,
        p_request_key: requestKey,
      })
      if (error) {
        // A Postgres/PostgREST response confirms the transaction failed, so a
        // corrected form can start a new request. Network failures keep the
        // key so retrying cannot reserve commissions twice.
        payoutRequestKey.current = null
        try { window.localStorage.removeItem(storageKey) } catch { /* storage is optional */ }
        throw error
      }
      payoutRequestKey.current = null
      try { window.localStorage.removeItem(storageKey) } catch { /* storage is optional */ }
      setNotice("Permintaan pencairan terkirim. Admin akan memprosesnya.")
      window.setTimeout(() => window.location.reload(), 1200)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengirim permintaan pencairan.")
    } finally {
      setBusy(false)
    }
  }

  const qrTarget = (data: string) => `/api/qr?data=${encodeURIComponent(data)}`

  return (
    <main className="account-shell">
      <header className="account-topbar">
        <Link href="/dashboard">← Kembali ke Dashboard</Link>
        <strong>TPW—LP · REFERRAL</strong>
      </header>

      <div className="account-main">
        <div className="account-eyebrow">REFERRAL CENTER</div>
        <h1>Referral <span>Center.</span></h1>
        <p className="account-lead">
          Satu orang = satu Solid Referral ID. Gunakan untuk semua media promosi. Komisi diperoleh dari
          transaksi valid yang berhasil dibayar, bukan dari kunjungan.
        </p>

        <div className="account-links">
          <Link href="/dashboard/profile">Profil & E-Wallet</Link>
          <Link href="/dashboard/membership">Keanggotaan</Link>
          <Link href="/help">Pusat Bantuan</Link>
        </div>

        {notice && <div className="account-notice" role="status">{notice}</div>}

        <div className="account-stat" style={{ marginBottom: 16 }}>
          <div><span>TOTAL KOMISI</span><strong>{idr(overview.total)}</strong></div>
          <div><span>PENDING</span><strong>{idr(overview.pending)}</strong></div>
          <div><span>TERSEDIA</span><strong>{idr(overview.available)}</strong></div>
          <div><span>DIBAYARKAN</span><strong>{idr(overview.paid)}</strong></div>
          <div><span>ANGGOTA REFERRAL</span><strong>{overview.referredCount}</strong></div>
        </div>

        <div className="account-grid">
          <section className="account-card">
            <h2>
              Solid Referral ID{" "}
              <HelpTip text="Identitas referral permanen Anda. Dipakai untuk tautan, QR, poster, dan website pribadi." />
            </h2>
            <p>Bagikan identitas ini melalui seluruh media promosi Anda.</p>

            <div className="account-refcode">
              <strong>{code || "—"}</strong>
              {code && (
                <button type="button" className="account-button ghost" onClick={() => void copy(code, "code")}>
                  {copied === "code" ? "Tersalin" : "Salin Kode"}
                </button>
              )}
            </div>

            {referralLink && (
              <label className="account-field" style={{ marginTop: 14 }}>
                <span>Tautan referral</span>
                <input value={referralLink} readOnly />
              </label>
            )}

            <div className="account-actions">
              {referralLink && (
                <button type="button" className="account-button" onClick={() => void copy(referralLink, "link")}>
                  {copied === "link" ? "Tautan tersalin" : "Salin Tautan"}
                </button>
              )}
              <span className="account-badge">Komisi {Math.round(membership.rate * 100)}%</span>
            </div>
          </section>

          <section className="account-card">
            <h2>QR Referral</h2>
            <p>QR menuju halaman pendaftaran dengan identitas referral Anda.</p>
            {referralLink ? (
              <div className="account-qr">
                <img src={qrTarget(referralLink)} alt="QR Referral" />
                <small>Pindai untuk mendaftar melalui referral Anda.</small>
                <a className="account-button ghost" href={qrTarget(referralLink)} download={`referral-${code}.png`}>Unduh QR</a>
              </div>
            ) : (
              <p>Kode referral belum tersedia.</p>
            )}
          </section>
        </div>

        <section className="account-card" style={{ marginTop: 16 }}>
          <h2>QR Website + Referral</h2>
          <p>
            QR menuju website publik Anda. Identitas referral tetap tersemat sehingga atribusi tetap terbaca
            saat pengunjung melakukan transaksi.
          </p>
          {pages.length === 0 ? (
            <p>Belum ada website Published. Terbitkan website untuk membuat QR website.</p>
          ) : (
            <div className="account-grid">
              {pages.map((page) => {
                const host = getLandingPageHostname(page.slug, page.domain_type as "lp" | "lpf")
                const url = page.slug ? `https://${host}?ref=${code}` : ""
                return (
                  <div className="account-card" key={page.id} style={{ background: "#14140f" }}>
                    <strong style={{ fontSize: 12 }}>{page.title}</strong>
                    <small style={{ color: "#86817a", display: "block", margin: "4px 0 10px" }}>{url}</small>
                    {url && (
                      <div className="account-qr">
                        <img src={qrTarget(url)} alt={`QR ${page.title}`} />
                        <a className="account-button ghost" href={qrTarget(url)} download={`website-${page.slug}.png`}>Unduh QR</a>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <div className="account-grid" style={{ marginTop: 16 }}>
          <section className="account-card">
            <h2>Riwayat Komisi</h2>
            <p>Komisi dari transaksi yang diatribusikan ke Anda.</p>
            {commissions.length === 0 ? (
              <p>Belum ada komisi. Komisi muncul setelah transaksi referral berhasil dibayar.</p>
            ) : (
              <div className="account-list">
                {commissions.map((item) => (
                  <div className="account-list-item" key={item.id}>
                    <div>
                      <strong>{idr(item.commission_amount)}</strong>
                      <small>
                        {item.commission_type === "first_purchase" ? "Pembelian pertama" : "Perpanjangan"} ·{" "}
                        {Math.round(Number(item.rate) * 100)}% dari {idr(item.base_amount)}
                      </small>
                      <small>{new Date(item.created_at).toLocaleString("id-ID")}</small>
                    </div>
                    <span className="account-badge">{item.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="account-card">
            <h2>Anggota Hasil Referral</h2>
            <p>Total {overview.referredCount} anggota menggunakan identitas referral Anda.</p>
            {attributions.length === 0 ? (
              <p>Belum ada anggota referral.</p>
            ) : (
              <div className="account-list">
                {attributions.map((item, index) => (
                  <div className="account-list-item" key={item.referred_user_id}>
                    <div>
                      <strong>Anggota #{index + 1}</strong>
                      <small>Bergabung {new Date(item.created_at).toLocaleDateString("id-ID")}</small>
                    </div>
                    <span className="account-badge">{item.referral_code}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="account-card" style={{ marginTop: 16 }}>
          <h2>
            Pencairan Komisi{" "}
            <HelpTip text="Pencairan memakai data e-wallet pada Profil. Nominal tidak boleh melebihi saldo tersedia." />
          </h2>
          <p>Saldo tersedia saat ini: <strong style={{ color: "#ff8a5d" }}>{idr(overview.available)}</strong></p>

          <div className="account-row">
            <label className="account-field">
              <span>Nominal</span>
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder="0" />
            </label>
            <label className="account-field">
              <span>Jenis pembayaran</span>
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                {["DANA", "OVO", "GoPay", "ShopeePay", "Transfer Bank"].map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>

          <div className="account-row">
            <label className="account-field">
              <span>Nomor tujuan</span>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Nomor akun / rekening" />
            </label>
            <label className="account-field">
              <span>Nama pemilik</span>
              <input value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Nama sesuai akun" />
            </label>
          </div>

          <div className="account-actions">
            <button type="button" className="account-button" disabled={busy} onClick={() => void requestPayout()}>
              {busy ? "Mengirim..." : "Ajukan Pencairan"}
            </button>
          </div>

          {payouts.length > 0 && (
            <div className="account-list" style={{ marginTop: 14 }}>
              {payouts.map((payout) => (
                <div className="account-list-item" key={payout.id}>
                  <div>
                    <strong>{idr(payout.amount)}</strong>
                    <small>{payout.method} · {payout.destination}</small>
                    <small>{new Date(payout.created_at).toLocaleString("id-ID")}</small>
                  </div>
                  <span className="account-badge">{payout.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="account-card" style={{ marginTop: 16 }}>
          <h2>Ketentuan Referral</h2>
          <p>
            Komisi mengikuti jenis keanggotaan referaler: LP 20%, LPF 30%. Komisi dihitung dari transaksi valid
            dan berhasil dibayar. Refund atau pembatalan membatalkan komisi terkait. Hak komisi yang sudah
            terbentuk tidak diubah secara retroaktif.
          </p>
        </section>
      </div>

      <HelpFab context="referral" />
    </main>
  )
}
