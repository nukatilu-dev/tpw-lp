"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { getLandingPageHostname } from "@/lib/domain"
import { createClient } from "@/lib/supabase/client"

type LandingPage = {
  id: string
  owner_id: string
  title: string
  template_key: string
  slug: string | null
  domain_type: "lp" | "lpf"
  status: string
  review_note: string | null
  content: Record<string, unknown>
  created_at: string
  published_at: string | null
}

type AuditLog = {
  id: string
  actor_id: string | null
  landing_page_id: string | null
  action: string
  reason: string | null
  metadata: Record<string, unknown>
  created_at: string
}

type ProfileInfo = {
  display_name: string | null
  whatsapp_phone: string | null
  whatsapp_opt_in: boolean
}

type MemberRow = {
  user_id: string
  email: string
  display_name: string | null
  membership_type: string
  membership_status: string
  marketing_status: "ON" | "OFF"
  referral_rate: number
  referral_code: string | null
  whatsapp_phone: string | null
  whatsapp_opt_in: boolean
  social_count: number
  joined_at: string
}

type TrialStatusRow = {
  user_id: string
  trial_started_at: string
  trial_expires_at: string
  trial_active: boolean
  days_remaining: number
}

type LpfApplicationRow = {
  application_id: string
  user_id: string
  email: string
  display_name: string | null
  status: string
  note: string | null
  decision_note: string | null
  created_at: string
  reviewed_at: string | null
  socials: { platform: string; url: string; handle: string | null; locked: boolean }[]
}

type ReferrerRow = {
  user_id: string
  email: string
  display_name: string | null
  referral_code: string | null
  referred_count: number
  total_commission: number
  pending_commission: number
  paid_commission: number
}

type PayoutRow = {
  id: string
  user_id: string
  email: string
  display_name: string | null
  amount: number
  method: string
  destination: string
  holder: string | null
  status: string
  note: string | null
  created_at: string
  processed_at: string | null
}

type SettingRow = {
  key: string
  value: Record<string, unknown>
  description: string | null
  updated_at: string
}

type PaymentQueueRow = {
  payment_id: string
  order_id: string
  user_id: string
  email: string
  display_name: string | null
  page_title: string | null
  amount: number
  duration_months: number
  plan_status: string | null
  order_status: string
  payment_status: string
  proof_path: string | null
  submitted_at: string
  reviewed_at: string | null
  rejection_note: string | null
}

type Filter =
  | "pending_review"
  | "published"
  | "draft"
  | "rejected"
  | "rejected_permanently"
  | "taken_down"
  | "all"

type Action = "publish" | "reject" | "reject_permanently" | "takedown" | "withdraw"
type RepairableField = { template_key: string; path: string; label: string; kind: string }

const templateLabels: Record<string, string> = {
  "business-profile": "Business Profile",
  "digital-menu": "Digital Menu",
  "product-catalog": "Product Catalog",
  "personal-cv": "Personal CV",
  "creative-portfolio": "Creative Portfolio",
}

const statusNames: Record<string, string> = {
  draft: "Draft",
  pending_review: "Menunggu review",
  published: "Published",
  rejected: "Ditolak",
  rejected_permanently: "Ditolak permanen",
  taken_down: "Takedown",
}

const actionNames: Record<string, string> = {
  submitted: "Mengajukan review",
  published: "Menerbitkan landing page",
  rejected: "Menolak pengajuan",
  rejected_permanently: "Menolak permanen",
  taken_down: "Melakukan takedown",
}

const formatIdr = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0)

export default function AdminClient({
  adminName,
  adminEmail,
  isOwner,
  trialStatuses,
  pages,
  logs,
  profiles,
  stats,
  members,
  marketingFeatureAvailable,
  lpfApplications,
  referrers,
  payouts,
  settings,
  payments,
  proofUrls,
}: {
  adminName: string
  adminEmail: string
  isOwner: boolean
  trialStatuses: TrialStatusRow[]
  pages: LandingPage[]
  logs: AuditLog[]
  profiles: Record<string, ProfileInfo>
  stats: Record<string, number>
  members: MemberRow[]
  marketingFeatureAvailable: boolean
  lpfApplications: LpfApplicationRow[]
  referrers: ReferrerRow[]
  payouts: PayoutRow[]
  settings: SettingRow[]
  payments: PaymentQueueRow[]
  proofUrls: Record<string, string>
}) {
  const router = useRouter()
  const [tab, setTab] = useState<
    "dashboard" | "pages" | "payments" | "membership" | "lpf" | "referral" | "guides" | "settings" | "logs"
  >("pages")
  const [filter, setFilter] = useState<Filter>("pending_review")
  const [search, setSearch] = useState("")
  const [templateFilter, setTemplateFilter] = useState("all")
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [repairFields, setRepairFields] = useState<Record<string, RepairableField[]>>({})
  const [repairPageId, setRepairPageId] = useState<string | null>(null)
  const [repairPaths, setRepairPaths] = useState<Record<string, string[]>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState("")
  const [memberBusy, setMemberBusy] = useState<string | null>(null)
  const [marketingBusy, setMarketingBusy] = useState<string | null>(null)
  const [lpfBusy, setLpfBusy] = useState<string | null>(null)
  const [payoutBusy, setPayoutBusy] = useState<string | null>(null)

  const counts = useMemo(
    () => ({
      all: pages.length,
      pending_review: pages.filter((p) => p.status === "pending_review").length,
      published: pages.filter((p) => p.status === "published").length,
      draft: pages.filter((p) => p.status === "draft").length,
      rejected: pages.filter((p) => p.status === "rejected").length,
      rejected_permanently: pages.filter((p) => p.status === "rejected_permanently").length,
      taken_down: pages.filter((p) => p.status === "taken_down").length,
    }),
    [pages]
  )

  const expiringTrials = trialStatuses.filter((trial) => trial.trial_active && trial.days_remaining <= 2).length
  const expiredTrials = trialStatuses.filter((trial) => !trial.trial_active).length

  const pageById = useMemo(
    () => Object.fromEntries(pages.map((page) => [page.id, page])),
    [pages]
  )

  const normalizedSearch = search.trim().toLowerCase()

  const filteredPages = pages.filter((page) => {
    const profile = profiles[page.owner_id]
    const template = templateLabels[page.template_key] || page.template_key

    const matchesStatus =
      filter === "all" || page.status === filter

    const matchesTemplate =
      templateFilter === "all" || page.template_key === templateFilter

    const searchText = [
      page.title,
      page.slug || "",
      page.owner_id,
      template,
      profile?.display_name || "",
      profile?.whatsapp_phone || "",
      page.status,
    ].join(" ").toLowerCase()

    return (
      matchesStatus &&
      matchesTemplate &&
      (!normalizedSearch || searchText.includes(normalizedSearch))
    )
  })

  const filteredLogs = logs.filter((log) => {
    const actor = log.actor_id ? profiles[log.actor_id] : null
    const page = log.landing_page_id ? pageById[log.landing_page_id] : null

    const searchText = [
      actor?.display_name || "",
      log.action,
      actionNames[log.action] || "",
      log.reason || "",
      page?.title || "",
      log.landing_page_id || "",
    ].join(" ").toLowerCase()

    return !normalizedSearch || searchText.includes(normalizedSearch)
  })

  async function runAction(page: LandingPage, action: Action) {
    const reason = (reasons[page.id] || "").trim()
    const editablePaths = repairPaths[page.id] || []

    if ((action === "reject" || action === "reject_permanently" || action === "takedown") && !reason) {
      setNotice("Isi alasan terlebih dahulu.")
      return
    }
    if (action === "reject" && editablePaths.length === 0) {
      setNotice("Pilih minimal satu field konten yang boleh diperbaiki.")
      return
    }

    const labels: Record<Action, string> = {
      publish: "menerbitkan",
      reject: "menolak",
      reject_permanently: "menolak secara permanen",
      takedown: "menurunkan",
      withdraw: "mengembalikan ke Draft untuk diedit",
    }

    if (!window.confirm(`Yakin ingin ${labels[action]} "${page.title}"?`)) {
      return
    }

    setBusyId(page.id)
    setNotice("Memproses tindakan admin...")

    try {
      const response = await fetch("/api/admin/landing-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: page.id,
          action,
          reason,
          editablePaths,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Tindakan gagal.")
      }

      const notification = result.notification?.status
      const notificationText =
        notification === "sent"
          ? " WhatsApp berhasil dikirim."
          : notification === "failed"
            ? " Status berubah, tetapi WhatsApp gagal dikirim."
            : notification === "not_configured"
              ? " WAHA belum dikonfigurasi."
              : notification === "skipped"
                ? " WhatsApp dilewati karena nomor atau persetujuan belum tersedia."
                : ""

      setNotice(`${result.message || "Tindakan berhasil."}${notificationText}`)
      router.refresh()
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Terjadi kesalahan."
      )
    } finally {
      setBusyId(null)
    }
  }

  async function loadRepairFields(page: LandingPage) {
    if (repairPageId === page.id) {
      setRepairPageId(null)
      return
    }
    setBusyId(page.id)
    try {
      const { data, error } = await createClient().rpc("admin_list_repairable_fields")
      if (error) throw error
      const templateFields = Array.isArray(data)
        ? (data as RepairableField[]).filter((field) => field.template_key === page.template_key)
        : []
      if (templateFields.length === 0) {
        throw new Error("Tidak ada field perbaikan yang tersedia untuk template ini.")
      }
      setRepairFields((current) => ({ ...current, [page.id]: templateFields }))
      setRepairPageId(page.id)
      setRepairPaths((current) => ({ ...current, [page.id]: [] }))
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal memuat field perbaikan.")
    } finally {
      setBusyId(null)
    }
  }

  async function setMembership(userId: string, type: "lp" | "lpf") {
    setMemberBusy(userId)
    setNotice("Memperbarui keanggotaan...")
    try {
      const { error } = await createClient()
        .rpc("admin_set_membership", { p_user_id: userId, p_type: type })
      if (error) throw error
      setNotice(`Keanggotaan diubah ke ${type.toUpperCase()}.`)
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengubah keanggotaan.")
    } finally {
      setMemberBusy(null)
    }
  }

  async function setMarketingStatus(userId: string, status: "ON" | "OFF") {
    setMarketingBusy(userId)
    setNotice("Memperbarui status Marketing...")
    try {
      const { error } = await createClient().rpc("admin_set_marketing_status", {
        p_user_id: userId,
        p_status: status,
      })
      if (error) throw error
      setNotice(`Marketing ${status === "ON" ? "diaktifkan" : "dinonaktifkan"}.`)
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengubah status Marketing.")
    } finally {
      setMarketingBusy(null)
    }
  }

  async function reviewLpf(applicationId: string, approve: boolean) {
    const reason = approve
      ? ""
      : window.prompt("Alasan penolakan pengajuan LPF:") || ""
    if (!approve && !reason.trim()) return

    setLpfBusy(applicationId)
    setNotice("Memproses pengajuan LPF...")
    try {
      const { error } = await createClient()
        .rpc("admin_review_lpf_application", {
          p_application_id: applicationId,
          p_approve: approve,
          p_reason: reason.trim() || null,
        })
      if (error) throw error
      setNotice(approve ? "Pengajuan LPF disetujui." : "Pengajuan LPF ditolak.")
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal memproses pengajuan LPF.")
    } finally {
      setLpfBusy(null)
    }
  }

  async function processPayout(payoutId: string, status: "processing" | "paid" | "rejected") {
    if (!window.confirm(`Tandai pencairan sebagai "${status}"?`)) return
    setPayoutBusy(payoutId)
    setNotice("Memproses pencairan...")
    try {
      const { error } = await createClient()
        .rpc("admin_process_payout", { p_payout_id: payoutId, p_status: status, p_note: null })
      if (error) throw error
      setNotice(`Pencairan ditandai: ${status}.`)
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal memproses pencairan.")
    } finally {
      setPayoutBusy(null)
    }
  }

  async function confirmPayment(paymentId: string) {
    if (!window.confirm("Konfirmasi pembayaran ini dan aktifkan masa aktif website?")) return
    setBusyId(paymentId)
    setNotice("Memverifikasi pembayaran...")
    try {
      const { error } = await createClient().rpc("admin_confirm_subscription_payment", { p_payment_id: paymentId })
      if (error) throw error
      setNotice("Pembayaran dikonfirmasi. Masa aktif website telah diaktifkan.")
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal mengonfirmasi pembayaran.")
    } finally {
      setBusyId(null)
    }
  }

  async function rejectPayment(paymentId: string) {
    const reason = window.prompt("Alasan penolakan pembayaran:") || ""
    if (!reason.trim()) return
    setBusyId(paymentId)
    setNotice("Menolak pembayaran...")
    try {
      const { error } = await createClient().rpc("admin_reject_subscription_payment", { p_payment_id: paymentId, p_reason: reason.trim() })
      if (error) throw error
      setNotice("Pembayaran ditolak. Pelanggan dapat mengirim ulang bukti.")
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Gagal menolak pembayaran.")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <div className="admin-eyebrow">TPW—LP / CONTROL CENTER</div>
          <h1>Admin <span>Console.</span></h1>
          <p>Validasi, publikasi, dan pengelolaan landing page pelanggan.</p>
        </div>
        <div className="admin-account">
          <strong>{adminName}</strong>
          <small>{adminEmail}</small>
          <a href="/dashboard">Kembali ke Dashboard ↗</a>
        </div>
      </header>

      <section className="admin-stats">
        <div><span>MENUNGGU REVIEW</span><strong>{counts.pending_review}</strong></div>
        <div><span>SUDAH PUBLISH</span><strong>{counts.published}</strong></div>
        <div><span>DRAFT</span><strong>{counts.draft}</strong></div>
        <div><span>TOTAL HALAMAN</span><strong>{counts.all}</strong></div>
      </section>

      <div className="admin-notice" role="status">
        Pengingat trial: {expiringTrials} akun berakhir dalam 2 hari, {expiredTrials} akun telah berakhir.
      </div>

      {notice && (
        <div className="admin-notice" role="status">
          {notice}
          <button onClick={() => setNotice("")} aria-label="Tutup pesan">×</button>
        </div>
      )}

      <nav className="admin-tabs" aria-label="Menu Admin">
        <button
          className={tab === "dashboard" ? "active" : ""}
          onClick={() => setTab("dashboard")}
        >
          Dashboard
        </button>
        <button
          className={tab === "pages" ? "active" : ""}
          onClick={() => setTab("pages")}
        >
          Landing Pages <span>{pages.length}</span>
        </button>
        <button
          className={tab === "membership" ? "active" : ""}
          onClick={() => setTab("membership")}
        >
          Keanggotaan <span>{members.length}</span>
        </button>
        <button
          className={tab === "payments" ? "active" : ""}
          onClick={() => setTab("payments")}
        >
          Orders & Payments{" "}
          <span>{payments.filter((p) => p.payment_status === "submitted").length}</span>
        </button>
        <button
          className={tab === "lpf" ? "active" : ""}
          onClick={() => setTab("lpf")}
        >
          LPF Verification{" "}
          <span>{lpfApplications.filter((a) => a.status === "pending").length}</span>
        </button>
        <button
          className={tab === "referral" ? "active" : ""}
          onClick={() => setTab("referral")}
        >
          Referral <span>{referrers.length}</span>
        </button>
        <button
          className={tab === "guides" ? "active" : ""}
          onClick={() => setTab("guides")}
        >
          Template Guide
        </button>
        <button
          className={tab === "settings" ? "active" : ""}
          onClick={() => setTab("settings")}
        >
          System Settings
        </button>
        <button
          className={tab === "logs" ? "active" : ""}
          onClick={() => setTab("logs")}
        >
          Log Aktivitas <span>{logs.length}</span>
        </button>
      </nav>

      {tab === "dashboard" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">SYSTEM OVERVIEW</div>
              <h2>Dashboard</h2>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>
              ↻ Refresh
            </button>
          </div>

          <div className="admin-stats">
            <div><span>TOTAL PENGGUNA</span><strong>{stats.total_users ?? 0}</strong></div>
            <div><span>ANGGOTA LP</span><strong>{stats.total_lp ?? 0}</strong></div>
            <div><span>ANGGOTA LPF</span><strong>{stats.total_lpf ?? 0}</strong></div>
            <div><span>PENGAJUAN LPF</span><strong>{stats.pending_lpf ?? 0}</strong></div>
          </div>
          <div className="admin-stats">
            <div><span>TOTAL WEBSITE</span><strong>{stats.total_websites ?? 0}</strong></div>
            <div><span>PUBLISHED</span><strong>{stats.published ?? 0}</strong></div>
            <div><span>DRAFT / REVIEW</span><strong>{stats.draft ?? 0}</strong></div>
            <div><span>TAKEDOWN</span><strong>{stats.taken_down ?? 0}</strong></div>
          </div>
          <div className="admin-stats">
            <div><span>TRANSAKSI LUNAS</span><strong>{stats.orders_paid ?? 0}</strong></div>
            <div><span>PENDAPATAN</span><strong>{formatIdr(stats.revenue ?? 0)}</strong></div>
            <div><span>TOTAL KOMISI</span><strong>{formatIdr(stats.commission_total ?? 0)}</strong></div>
            <div><span>PENCAIRAN DIMINTA</span><strong>{stats.payouts_requested ?? 0}</strong></div>
          </div>

          <div className="admin-section-heading" style={{ marginTop: 22 }}>
            <div>
              <div className="admin-eyebrow">RECENT ACTIVITY</div>
              <h2>Aktivitas Terbaru</h2>
            </div>
          </div>
          {logs.length === 0 ? (
            <div className="admin-empty">
              <span>✳</span>
              <h3>Belum ada aktivitas.</h3>
            </div>
          ) : (
            <div className="admin-logs">
              {logs.slice(0, 8).map((log) => {
                const actor = log.actor_id ? profiles[log.actor_id] : null
                return (
                  <article className="admin-log-row" key={log.id}>
                    <div className="admin-log-marker" />
                    <div className="admin-log-main">
                      <strong>{actionNames[log.action] || log.action}</strong>
                      <small>
                        Oleh: {actor?.display_name || "Admin"}
                        {" · "}
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </small>
                    </div>
                    <span className="admin-log-action">{log.action}</span>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      ) : tab === "pages" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">CONTENT MODERATION</div>
              <h2>Landing Page Queue</h2>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>
              ↻ Refresh
            </button>
          </div>

          <div className="admin-controls">
            <input
              className="admin-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama pelanggan, judul, nomor WA, slug..."
            />
            <select
              className="admin-template-select"
              value={templateFilter}
              onChange={(event) => setTemplateFilter(event.target.value)}
              aria-label="Filter template"
            >
              <option value="all">Semua template</option>
              {Object.entries(templateLabels).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>

          <nav className="admin-filters" aria-label="Filter status">
            {(
              [
                ["pending_review", "Menunggu", counts.pending_review],
                ["published", "Published", counts.published],
                ["draft", "Draft", counts.draft],
                ["rejected", "Ditolak", counts.rejected],
                ["rejected_permanently", "Ditolak permanen", counts.rejected_permanently],
                ["taken_down", "Takedown", counts.taken_down],
                ["all", "Semua", counts.all],
              ] as [Filter, string, number][]
            ).map(([key, label, count]) => (
              <button
                key={key}
                className={filter === key ? "active" : ""}
                onClick={() => setFilter(key)}
              >
                {label} <span>{count}</span>
              </button>
            ))}
          </nav>

          {filteredPages.length === 0 ? (
            <div className="admin-empty">
              <span>✳</span>
              <h3>Tidak ada landing page yang cocok.</h3>
              <p>Coba ubah pencarian atau filter.</p>
            </div>
          ) : (
            <div className="admin-page-list">
              {filteredPages.map((page) => {
                const profile = profiles[page.owner_id]
                const isBusy = busyId === page.id

                return (
                  <article className="admin-page-card" key={page.id}>
                    <div className="admin-page-top">
                      <div>
                        <span className={`admin-status status-${page.status}`}>
                          {statusNames[page.status] || page.status}
                        </span>
                        <h3>{page.title}</h3>
                        <p>{templateLabels[page.template_key] || page.template_key}</p>
                      </div>
                      <time>
                        {new Date(page.created_at).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </time>
                    </div>

                    <div className="admin-owner">
                      <div>
                        <small>PEMILIK</small>
                        <strong>{profile?.display_name || "Pengguna TPW-LP"}</strong>
                      </div>
                      <div>
                        <small>WHATSAPP</small>
                        <strong>{profile?.whatsapp_phone || "Belum diisi"}</strong>
                      </div>
                      <div>
                        <small>IZIN NOTIFIKASI</small>
                        <strong>{profile?.whatsapp_opt_in ? "Disetujui" : "Belum disetujui"}</strong>
                      </div>
                    </div>

                    <div className="admin-page-meta">
                      <span>Slug: {page.slug || "Belum ditentukan"}</span>
                      {page.status === "published" && page.slug && (
                        <a href={`https://${getLandingPageHostname(page.slug, page.domain_type)}`} target="_blank" rel="noreferrer">
                          Buka website ↗
                        </a>
                      )}
                    </div>

                    <details className="admin-content-preview">
                      <summary>Lihat data konten / preview struktur</summary>
                      <pre>{JSON.stringify(page.content || {}, null, 2)}</pre>
                    </details>

                    {page.review_note && (
                      <div className="admin-review-note">
                        Catatan terakhir: {page.review_note}
                      </div>
                    )}

                    {(page.status === "pending_review" || page.status === "published" || page.status === "rejected") && (
                      <div className="admin-actions">
                        <input
                          value={reasons[page.id] || ""}
                          onChange={(event) =>
                            setReasons((current) => ({
                              ...current,
                              [page.id]: event.target.value,
                            }))
                          }
                          placeholder={
                            page.status === "pending_review"
                              ? "Alasan penolakan"
                              : page.status === "rejected"
                                ? "Alasan penolakan permanen"
                                : "Alasan takedown"
                          }
                          aria-label="Alasan tindakan admin"
                        />

                        {page.status === "pending_review" && (
                          <>
                            <button
                              className="admin-button admin-publish"
                              disabled={isBusy || !page.slug}
                              onClick={() => runAction(page, "publish")}
                            >
                              {isBusy ? "Memproses..." : "Publish"}
                            </button>
                            <button
                              className="admin-button admin-reject"
                              disabled={isBusy}
                              onClick={() => void loadRepairFields(page)}
                            >
                              {repairPageId === page.id ? "Tutup field perbaikan" : "Reject"}
                            </button>
                            <button
                              className="admin-button admin-withdraw"
                              disabled={isBusy}
                              onClick={() => runAction(page, "withdraw")}
                            >
                              Tarik & Edit
                            </button>
                          </>
                        )}

                        {page.status === "published" && (
                          <button
                            className="admin-button admin-takedown"
                            disabled={isBusy}
                            onClick={() => runAction(page, "takedown")}
                          >
                            Takedown
                          </button>
                        )}
                        {page.status === "rejected" && (
                          <button
                            className="admin-button admin-reject"
                            disabled={isBusy}
                            onClick={() => runAction(page, "reject_permanently")}
                          >
                            Tolak Permanen
                          </button>
                        )}
                        {page.status === "pending_review" && repairPageId === page.id && (
                          <div className="admin-repair-fields" role="group" aria-label="Field yang boleh diperbaiki">
                            <strong>Pilih field konten yang boleh diperbaiki</strong>
                            <div>
                              {(repairFields[page.id] || []).map((field) => {
                                const selected = (repairPaths[page.id] || []).includes(field.path)
                                return (
                                  <label key={field.path}>
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={(event) => setRepairPaths((current) => ({
                                        ...current,
                                        [page.id]: event.target.checked
                                          ? [...(current[page.id] || []), field.path]
                                          : (current[page.id] || []).filter((path) => path !== field.path),
                                      }))}
                                    />
                                    {field.label}
                                  </label>
                                )
                              })}
                            </div>
                            <button
                              className="admin-button admin-reject"
                              disabled={isBusy || (repairPaths[page.id] || []).length === 0}
                              onClick={() => runAction(page, "reject")}
                            >
                              Konfirmasi Reject
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      ) : tab === "payments" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">ORDERS & PAYMENTS</div>
              <h2>Verifikasi Pembayaran</h2>
              <p className="admin-log-description">
                Periksa bukti transfer. Konfirmasi akan mengaktifkan masa aktif dan mencatat komisi referral.
              </p>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>↻ Refresh</button>
          </div>

          {payments.length === 0 ? (
            <div className="admin-empty"><span>✳</span><h3>Belum ada pembayaran.</h3></div>
          ) : (
            <div className="admin-page-list">
              {payments.map((payment) => {
                const isBusy = busyId === payment.payment_id
                return (
                  <article className="admin-page-card" key={payment.payment_id}>
                    <div className="admin-page-top">
                      <div>
                        <span className={`admin-status ${payment.payment_status === "submitted" ? "status-pending_review" : payment.payment_status === "approved" ? "status-published" : "status-rejected"}`}>
                          {payment.payment_status}
                        </span>
                        <h3>{formatIdr(payment.amount)} · {payment.duration_months} bulan</h3>
                        <p>{payment.display_name || payment.email} · {payment.page_title || "-"}</p>
                      </div>
                      <time>{new Date(payment.submitted_at).toLocaleDateString("id-ID")}</time>
                    </div>

                    <div className="admin-owner">
                      <div><small>EMAIL</small><strong>{payment.email}</strong></div>
                      <div><small>STATUS ORDER</small><strong>{payment.order_status}</strong></div>
                      <div><small>MASA AKTIF</small><strong>{payment.plan_status || "-"}</strong></div>
                    </div>

                    {payment.rejection_note && (
                      <div className="admin-review-note">Catatan: {payment.rejection_note}</div>
                    )}

                    {payment.proof_path && proofUrls[payment.payment_id] && (
                      <div className="admin-page-meta">
                        <a href={proofUrls[payment.payment_id]} target="_blank" rel="noreferrer">Lihat bukti pembayaran ↗</a>
                      </div>
                    )}

                    {payment.payment_status === "submitted" && (
                      <div className="admin-actions">
                        <button className="admin-button admin-publish" disabled={isBusy} onClick={() => void confirmPayment(payment.payment_id)}>
                          Konfirmasi
                        </button>
                        <button className="admin-button admin-reject" disabled={isBusy} onClick={() => void rejectPayment(payment.payment_id)}>
                          Tolak
                        </button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </section>
      ) : tab === "membership" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">MEMBER CONTROL</div>
              <h2>Keanggotaan</h2>
              <p className="admin-log-description">
                Kelola jenis keanggotaan LP / LPF. Perubahan tercatat di Activity Logs.
              </p>
              {!marketingFeatureAvailable && (
                <p className="admin-review-note" role="status">
                  Status Marketing belum tersedia. Migration Marketing perlu diterapkan sebelum status dapat dikelola.
                </p>
              )}
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>↻ Refresh</button>
          </div>

          <input
            className="admin-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama, email, referral ID..."
          />

          {members.length === 0 ? (
            <div className="admin-empty"><span>✳</span><h3>Belum ada anggota.</h3></div>
          ) : (
            <div className="admin-page-list">
              {members
                .filter((m) => {
                  if (!normalizedSearch) return true
                  return [m.display_name || "", m.email, m.referral_code || ""].join(" ").toLowerCase().includes(normalizedSearch)
                })
                .map((m) => (
                  <article className="admin-page-card" key={m.user_id}>
                    <div className="admin-page-top">
                      <div>
                        <span className={`admin-status ${m.membership_type === "lpf" ? "status-published" : "status-draft"}`}>
                          {m.membership_type.toUpperCase()}
                        </span>
                        <span className={`admin-status ${marketingFeatureAvailable && m.marketing_status === "ON" ? "status-published" : "status-draft"}`}>
                          {marketingFeatureAvailable ? `MARKETING ${m.marketing_status}` : "MARKETING BELUM TERSEDIA"}
                        </span>
                        <h3>{m.display_name || m.email}</h3>
                        <p>{m.email}</p>
                      </div>
                      <time>{new Date(m.joined_at).toLocaleDateString("id-ID")}</time>
                    </div>
                    <div className="admin-owner">
                      <div><small>REFERRAL ID</small><strong>{m.referral_code || "-"}</strong></div>
                      <div><small>KOMISI</small><strong>{Math.round(Number(m.referral_rate) * 100)}%</strong></div>
                      <div><small>MEDIA SOSIAL</small><strong>{m.social_count}</strong></div>
                    </div>
                    <div className="admin-actions">
                      <button
                        className="admin-button admin-reject"
                        disabled={memberBusy === m.user_id || m.membership_type === "lp"}
                        onClick={() => void setMembership(m.user_id, "lp")}
                      >
                        Jadikan LP
                      </button>
                      <button
                        className="admin-button admin-publish"
                        disabled={memberBusy === m.user_id || m.membership_type === "lpf"}
                        onClick={() => void setMembership(m.user_id, "lpf")}
                      >
                        Jadikan LPF
                      </button>
                      <button
                        className={`admin-button ${m.marketing_status === "ON" ? "admin-reject" : "admin-publish"}`}
                        disabled={!isOwner || !marketingFeatureAvailable || marketingBusy === m.user_id}
                        onClick={() => void setMarketingStatus(m.user_id, m.marketing_status === "ON" ? "OFF" : "ON")}
                        title={isOwner ? "Hanya Owner yang dapat mengubah entitlement Marketing" : "Hanya Owner yang dapat mengubah entitlement Marketing"}
                      >
                        {marketingBusy === m.user_id
                          ? "Menyimpan..."
                          : m.marketing_status === "ON" ? "Matikan Marketing" : "Aktifkan Marketing"}
                      </button>
                      {!isOwner && <small role="note">Perubahan Marketing hanya tersedia untuk Owner.</small>}
                    </div>
                  </article>
                ))}
            </div>
          )}
        </section>
      ) : tab === "lpf" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">LPF VERIFICATION</div>
              <h2>Verifikasi LPF</h2>
              <p className="admin-log-description">
                Periksa identitas dan kelayakan akun media sosial sebelum menyetujui.
              </p>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>↻ Refresh</button>
          </div>

          {lpfApplications.length === 0 ? (
            <div className="admin-empty"><span>✳</span><h3>Belum ada pengajuan LPF.</h3></div>
          ) : (
            <div className="admin-page-list">
              {lpfApplications.map((app) => (
                <article className="admin-page-card" key={app.application_id}>
                  <div className="admin-page-top">
                    <div>
                      <span
                        className={`admin-status ${
                          app.status === "approved" ? "status-published"
                          : app.status === "rejected" ? "status-rejected"
                          : "status-pending_review"
                        }`}
                      >
                        {app.status}
                      </span>
                      <h3>{app.display_name || app.email}</h3>
                      <p>{app.email}</p>
                    </div>
                    <time>{new Date(app.created_at).toLocaleDateString("id-ID")}</time>
                  </div>

                  <div className="admin-owner" style={{ flexWrap: "wrap" }}>
                    {app.socials.length === 0 && <div><small>MEDIA SOSIAL</small><strong>Tidak ada</strong></div>}
                    {app.socials.map((social, index) => (
                      <div key={index}>
                        <small>{social.platform.toUpperCase()}{social.locked ? " · TERKUNCI" : ""}</small>
                        <a href={social.url} target="_blank" rel="noreferrer">{social.handle || social.url}</a>
                      </div>
                    ))}
                  </div>

                  {app.note && <div className="admin-review-note">Catatan pengaju: {app.note}</div>}
                  {app.decision_note && <div className="admin-review-note">Keputusan: {app.decision_note}</div>}

                  {app.status === "pending" && (
                    <div className="admin-actions">
                      <button className="admin-button admin-publish" disabled={lpfBusy === app.application_id} onClick={() => void reviewLpf(app.application_id, true)}>Approve</button>
                      <button className="admin-button admin-reject" disabled={lpfBusy === app.application_id} onClick={() => void reviewLpf(app.application_id, false)}>Reject</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : tab === "referral" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">REFERRAL MANAGEMENT</div>
              <h2>Referral</h2>
              <p className="admin-log-description">
                Referaler, komisi, dan pencairan. Komisi mengikuti keanggotaan referaler.
              </p>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>↻ Refresh</button>
          </div>

          <h3 style={{ fontSize: 13, margin: "0 0 10px" }}>Pencairan Komisi</h3>
          {payouts.length === 0 ? (
            <div className="admin-empty"><span>✳</span><h3>Belum ada permintaan pencairan.</h3></div>
          ) : (
            <div className="admin-page-list">
              {payouts.map((payout) => (
                <article className="admin-page-card" key={payout.id}>
                  <div className="admin-page-top">
                    <div>
                      <span className={`admin-status ${payout.status === "paid" ? "status-published" : payout.status === "rejected" ? "status-rejected" : "status-pending_review"}`}>
                        {payout.status}
                      </span>
                      <h3>{formatIdr(payout.amount)}</h3>
                      <p>{payout.display_name || payout.email} · {payout.method} · {payout.destination}</p>
                    </div>
                    <time>{new Date(payout.created_at).toLocaleDateString("id-ID")}</time>
                  </div>
                  {(payout.status === "requested" || payout.status === "processing") && (
                    <div className="admin-actions">
                      <button className="admin-button admin-publish" disabled={payoutBusy === payout.id} onClick={() => void processPayout(payout.id, "paid")}>Tandai Dibayar</button>
                      <button className="admin-button admin-withdraw" disabled={payoutBusy === payout.id} onClick={() => void processPayout(payout.id, "processing")}>Proses</button>
                      <button className="admin-button admin-reject" disabled={payoutBusy === payout.id} onClick={() => void processPayout(payout.id, "rejected")}>Tolak</button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          <h3 style={{ fontSize: 13, margin: "22px 0 10px" }}>Referaler</h3>
          {referrers.length === 0 ? (
            <div className="admin-empty"><span>✳</span><h3>Belum ada referaler.</h3></div>
          ) : (
            <div className="admin-page-list">
              {referrers.map((ref) => (
                <article className="admin-page-card" key={ref.user_id}>
                  <div className="admin-page-top">
                    <div>
                      <span className="admin-status status-published">{ref.referral_code || "—"}</span>
                      <h3>{ref.display_name || ref.email}</h3>
                      <p>{ref.email}</p>
                    </div>
                    <time>{ref.referred_count} anggota</time>
                  </div>
                  <div className="admin-owner">
                    <div><small>TOTAL KOMISI</small><strong>{formatIdr(ref.total_commission)}</strong></div>
                    <div><small>TERSEDIA</small><strong>{formatIdr(ref.pending_commission)}</strong></div>
                    <div><small>DIBAYARKAN</small><strong>{formatIdr(ref.paid_commission)}</strong></div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : tab === "guides" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">TEMPLATE MANAGEMENT</div>
              <h2>Template Guide</h2>
              <p className="admin-log-description">
                Lihat dan uji lima contoh Content Guide TPW sebelum digunakan pelanggan.
              </p>
            </div>
            <a className="admin-refresh" href="/admin/template-guides">
              Buka Template Guide ↗
            </a>
          </div>
          <div className="admin-empty">
            <span>✳</span>
            <h3>Template Guide TPW</h3>
            <p>
              Kelola pemeriksaan tampilan Tahu Hejo, Leeloo, Kedai Kopi,
              Katalog Produk, dan Kreatif Sendiri melalui halaman preview.
            </p>
            <a className="admin-refresh" href="/admin/template-guides">
              Lihat dan uji Template Guide ↗
            </a>
          </div>
        </section>
      ) : tab === "settings" ? (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">SYSTEM SETTINGS</div>
              <h2>Pengaturan Sistem</h2>
              <p className="admin-log-description">
                Nilai JSON yang dipakai sistem: paket layanan, persentase referral, dan syarat LPF.
              </p>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>↻ Refresh</button>
          </div>

          <div className="admin-page-list">
            {settings.map((setting) => (
              <article className="admin-page-card" key={setting.key}>
                <div className="admin-page-top">
                  <div>
                    <span className="admin-status status-draft">{setting.key}</span>
                    <h3>{setting.description || setting.key}</h3>
                  </div>
                  <time>{new Date(setting.updated_at).toLocaleDateString("id-ID")}</time>
                </div>
                <textarea
                  className="admin-setting-editor"
                  defaultValue={JSON.stringify(setting.value, null, 2)}
                  onBlur={async (event) => {
                    const text = event.target.value
                    try {
                      const value = JSON.parse(text)
                      const { error } = await createClient()
                        .rpc("admin_update_setting", { p_key: setting.key, p_value: value })
                      if (error) throw error
                      setNotice(`Pengaturan ${setting.key} disimpan.`)
                    } catch (error) {
                      setNotice(error instanceof Error ? error.message : "JSON tidak valid.")
                    }
                  }}
                  rows={Math.min(10, Math.max(3, JSON.stringify(setting.value, null, 2).split("\n").length))}
                />
                <small style={{ display: "block", color: "#7d786f", marginTop: 6, fontSize: 10 }}>
                  Format JSON. Perubahan tersimpan saat kolom kehilangan fokus.
                </small>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <section className="admin-workspace">
          <div className="admin-section-heading">
            <div>
              <div className="admin-eyebrow">SYSTEM TRACE</div>
              <h2>Log Aktivitas</h2>
              <p className="admin-log-description">
                Catatan pengajuan, publikasi, penolakan, dan takedown.
              </p>
            </div>
            <button className="admin-refresh" onClick={() => router.refresh()}>
              ↻ Refresh
            </button>
          </div>

          <input
            className="admin-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari aktivitas, nama pelanggan, judul halaman..."
          />

          {filteredLogs.length === 0 ? (
            <div className="admin-empty">
              <span>✳</span>
              <h3>Belum ada aktivitas yang cocok.</h3>
              <p>Log akan tercatat saat pelanggan mengajukan review atau admin mengambil tindakan.</p>
            </div>
          ) : (
            <div className="admin-logs">
              {filteredLogs.map((log) => {
                const actor = log.actor_id ? profiles[log.actor_id] : null
                const page = log.landing_page_id ? pageById[log.landing_page_id] : null

                return (
                  <article className="admin-log-row" key={log.id}>
                    <div className="admin-log-marker" />
                    <div className="admin-log-main">
                      <strong>{actionNames[log.action] || log.action}</strong>
                      <span>{page?.title || "Landing page tidak tersedia"}</span>
                      <small>
                        Oleh: {actor?.display_name || "Akun tidak ditemukan"}
                        {" · "}
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </small>
                      {log.reason && <p>{log.reason}</p>}
                    </div>
                    <span className="admin-log-action">{log.action}</span>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      <footer className="admin-footer">
        TPW—LP ADMIN · Owner access · {adminEmail}
      </footer>
    </main>
  )
}
