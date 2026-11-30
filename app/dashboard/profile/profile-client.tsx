"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import HelpFab from "@/components/help/help-fab"
import HelpTip from "@/components/help/tooltip"

type Props = {
  userId: string
  email: string
  profile: Record<string, unknown>
  membership: { type: string; status: string; rate: number }
}

const WALLET_TYPES = ["DANA", "OVO", "GoPay", "ShopeePay", "Transfer Bank"]

function str(value: unknown): string {
  return typeof value === "string" ? value : ""
}

export default function ProfileClient({ userId, email, profile, membership }: Props) {
  const [displayName, setDisplayName] = useState(str(profile.display_name))
  const [phone, setPhone] = useState(str(profile.phone))
  const [address, setAddress] = useState(str(profile.address_line))
  const [city, setCity] = useState(str(profile.city))
  const [avatarUrl, setAvatarUrl] = useState(str(profile.avatar_url))
  const [whatsapp, setWhatsapp] = useState(str(profile.whatsapp_phone))
  const [whatsappOptIn, setWhatsappOptIn] = useState(Boolean(profile.whatsapp_opt_in))
  const [walletType, setWalletType] = useState(str(profile.wallet_type) || "DANA")
  const [walletNumber, setWalletNumber] = useState(str(profile.wallet_number))
  const [walletHolder, setWalletHolder] = useState(str(profile.wallet_holder))
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const avatarInput = useRef<HTMLInputElement>(null)

  async function uploadAvatar(file?: File) {
    if (!file) return
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setNotice("Format foto profil harus JPG, PNG, atau WebP.")
      return
    }
    if (file.size > 4 * 1024 * 1024) {
      setNotice("Ukuran foto profil maksimal 4 MB.")
      return
    }
    setBusy(true)
    setNotice("Mengunggah foto profil...")
    try {
      const supabase = createClient()
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"
      const path = `${userId}/avatar-${Date.now()}.${ext}`
      const { error } = await supabase.storage
        .from("website-assets")
        .upload(path, file, { cacheControl: "3600", upsert: true, contentType: file.type })
      if (error) throw error
      const { data } = supabase.storage.from("website-assets").getPublicUrl(path)
      setAvatarUrl(data.publicUrl)
      setNotice("Foto profil siap disimpan. Tekan Simpan Profil.")
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengunggah foto profil.")
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setNotice("Menyimpan profil...")
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("save_my_profile", {
        p_payload: {
          display_name: displayName.trim(),
          phone: phone.trim(),
          address_line: address.trim(),
          city: city.trim(),
          avatar_url: avatarUrl.trim(),
          whatsapp_phone: whatsapp.trim(),
          whatsapp_opt_in: whatsappOptIn,
          wallet_type: walletType,
          wallet_number: walletNumber.trim(),
          wallet_holder: walletHolder.trim(),
        },
      })
      if (error) throw error
      setNotice("Profil berhasil disimpan.")
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal menyimpan profil.")
    } finally {
      setBusy(false)
    }
  }

  const isLpf = membership.type === "lpf"

  return (
    <main className="account-shell">
      <header className="account-topbar">
        <Link href="/dashboard">← Kembali ke Dashboard</Link>
        <strong>TPW—LP · PROFIL</strong>
      </header>

      <div className="account-main">
        <div className="account-eyebrow">ACCOUNT SETTINGS</div>
        <h1>Profil <span>Anda.</span></h1>
        <p className="account-lead">
          Profil menjadi pusat identitas, kontak, dan tujuan pencairan komisi Anda.
        </p>

        <div className="account-links">
          <Link href="/dashboard/referral">Referral Center</Link>
          <Link href="/dashboard/membership">Keanggotaan</Link>
          <Link href="/help">Pusat Bantuan</Link>
        </div>

        {notice && <div className="account-notice" role="status">{notice}</div>}

        <div className="account-grid">
          <section className="account-card">
            <h2>Informasi Pribadi</h2>
            <p>Nama, alamat, dan foto profil yang Anda tampilkan.</p>

            <div className="account-field">
              <span>Foto profil</span>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: "50%",
                    overflow: "hidden",
                    background: "#2a2a26",
                    display: "grid",
                    placeItems: "center",
                    flex: "0 0 auto",
                  }}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Foto profil" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <span style={{ fontSize: 20, color: "#8d8880" }}>{displayName.charAt(0).toUpperCase() || "U"}</span>
                  )}
                </span>
                <button type="button" className="account-button ghost" disabled={busy} onClick={() => avatarInput.current?.click()}>
                  {avatarUrl ? "Ganti Foto" : "Pilih Foto"}
                </button>
                {avatarUrl && (
                  <button type="button" className="account-button ghost" disabled={busy} onClick={() => setAvatarUrl("")}>
                    Hapus
                  </button>
                )}
              </div>
            </div>

            <label className="account-field">
              <span>Nama lengkap</span>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Nama Anda" />
            </label>

            <label className="account-field">
              <span>Email</span>
              <input value={email} readOnly disabled />
              <small>Email login tidak dapat diubah di sini.</small>
            </label>

            <label className="account-field">
              <span>Alamat</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat" />
            </label>

            <div className="account-row">
              <label className="account-field">
                <span>Kota</span>
                <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Kota" />
              </label>
              <label className="account-field">
                <span>Nomor telepon</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" />
              </label>
            </div>
          </section>

          <section className="account-card">
            <h2>
              WhatsApp Aktif{" "}
              <HelpTip text="Saat aktif, nomor dapat ditampilkan sebagai kontak. Saat nonaktif, nomor tetap tersimpan." />
            </h2>
            <p>Nomor WhatsApp yang digunakan sebagai kontak aktif.</p>

            <div className="account-toggle">
              <div>
                <strong>{whatsappOptIn ? "WhatsApp aktif" : "WhatsApp nonaktif"}</strong>
                <small>{whatsappOptIn ? "Nomor dapat ditampilkan sebagai kontak." : "Nomor tetap tersimpan, tidak ditampilkan."}</small>
              </div>
              <button
                type="button"
                className={`account-switch ${whatsappOptIn ? "is-on" : ""}`}
                role="switch"
                aria-checked={whatsappOptIn}
                aria-label="Aktifkan WhatsApp"
                onClick={() => setWhatsappOptIn((v) => !v)}
              />
            </div>

            <label className="account-field">
              <span>Nomor WhatsApp</span>
              <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="08xxxxxxxxxx" inputMode="tel" />
              <small>Gunakan format internasional, misalnya 628xxxxxxxxx.</small>
            </label>

            <h2 style={{ marginTop: 22 }}>Keanggotaan</h2>
            <p>Jenis keanggotaan menentukan hak referral Anda.</p>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span className={`account-badge ${isLpf ? "lpf" : "lp"}`}>
                {isLpf ? "LPF — FREE" : "LP — REGULER"}
              </span>
              <span className="account-badge">Komisi {Math.round(membership.rate * 100)}%</span>
              <Link href="/dashboard/membership" className="account-button ghost">Kelola Keanggotaan</Link>
            </div>
          </section>

          <section className="account-card">
            <h2>
              E-Wallet & Pencairan{" "}
              <HelpTip text="Data ini hanya dipakai untuk pembayaran komisi dan tidak ditampilkan secara publik." />
            </h2>
            <p>Tujuan pencairan hak komisi referral. Data tidak ditampilkan secara publik.</p>

            <label className="account-field">
              <span>Jenis pembayaran</span>
              <select value={walletType} onChange={(e) => setWalletType(e.target.value)}>
                {WALLET_TYPES.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </label>

            <label className="account-field">
              <span>Nomor akun / rekening</span>
              <input value={walletNumber} onChange={(e) => setWalletNumber(e.target.value)} placeholder="Nomor akun" inputMode="numeric" />
            </label>

            <label className="account-field">
              <span>Nama pemilik</span>
              <input value={walletHolder} onChange={(e) => setWalletHolder(e.target.value)} placeholder="Nama sesuai akun" />
            </label>

            <div className="account-actions">
              <button type="button" className="account-button" disabled={busy} onClick={() => void save()}>
                {busy ? "Menyimpan..." : "Simpan Profil"}
              </button>
              <button type="button" className="account-button ghost" disabled={busy} onClick={() => window.location.reload()}>
                Muat ulang
              </button>
            </div>
          </section>
        </div>
      </div>

      <input
        ref={avatarInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => { void uploadAvatar(e.target.files?.[0]); e.currentTarget.value = "" }}
      />

      <HelpFab context="profile" />
    </main>
  )
}
