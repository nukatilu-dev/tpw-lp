"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  CircleHelp,
  Copy,
  Download,
  ExternalLink,
  FileImage,
  Globe2,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Plus,
  Settings2,
  UserRound,
  X,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { getLandingPageHostname } from "@/lib/domain"
import type { CustomerLandingPage, CustomerLifecycleEvent, CustomerNotification } from "./page"

type CustomerOrder = {
  id: string
  landing_page_id: string
  duration_months: number
  amount: number
  status: string
  created_at: string
  paid_at: string | null
  period_start: string | null
  period_end: string | null
}

type CustomerPayment = {
  id: string
  order_id: string
  status: string
  rejection_note: string | null
  submitted_at: string
}

type CustomerSubscription = {
  id: string
  landing_page_id: string
  last_order_id: string | null
  plan_code: string
  status: string
  starts_at: string
  expires_at: string
}

type UserInfo = {
  id: string
  name: string
  email: string
  isAdmin: boolean
  hasReferralAccess: boolean
  whatsappPhone: string
  referralCode: string
}

const templateNames: Record<string, string> = {
  "business-profile": "Business Profile",
  "digital-menu": "Digital Menu",
  "product-catalog": "Product Catalog",
  "personal-cv": "Personal CV",
  "creative-portfolio": "Creative Portfolio",
}

const statusNames: Record<string, string> = {
  draft: "Draft",
  pending_review: "Menunggu Review",
  published: "Published",
  rejected: "Perlu Perbaikan",
  rejected_permanently: "Ditolak Permanen",
  taken_down: "Diturunkan",
  created: "Draft dibuat",
  submitted: "Diajukan untuk review",
  resubmitted: "Diajukan ulang",
  withdrawn: "Ajuan ditarik",
  deleted: "Dihapus",
  content_repaired: "Perbaikan disimpan",
}

const MAX_DRAFT_SLOTS = 5
const MAX_PENDING_SUBMISSIONS = 3
const TAKEDOWN_CONFIRMATION = "SISA KONTRAK SAYA HANGUS"
const DASHBOARD_TEMPLATES = [
  { key: "business-profile", label: "Business Profile", description: "Kenalkan bisnis, layanan, dan cara pelanggan menghubungi Anda." },
  { key: "personal-cv", label: "Personal CV", description: "Tampilkan profil, pengalaman, keahlian, dan karya." },
  { key: "digital-menu", label: "Digital Menu", description: "Susun menu, harga, dan jalur pemesanan." },
  { key: "product-catalog", label: "Product Catalog", description: "Tampilkan produk dan informasi pemesanan." },
  { key: "creative-portfolio", label: "Creative Portfolio", description: "Sorot karya, proses, dan identitas kreatif." },
] as const

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  })
}

function getDomain(page: CustomerLandingPage) {
  return getLandingPageHostname(page.slug, page.domain_type)
}

export default function DashboardClient({
  user,
  pages,
  orders,
  payments,
  subscriptions,
  notifications,
  lifecycleHistory,
}: {
  user: UserInfo
  pages: CustomerLandingPage[]
  orders: CustomerOrder[]
  payments: CustomerPayment[]
  subscriptions: CustomerSubscription[]
  notifications: CustomerNotification[]
  lifecycleHistory: CustomerLifecycleEvent[]
}) {
  const searchParams = useSearchParams()
  const [active, setActive] = useState("Overview")
  const [mobileNav, setMobileNav] = useState(false)
  const [toast, setToast] = useState("")
  const [selectedDomainId, setSelectedDomainId] = useState("")
  const [notificationItems, setNotificationItems] = useState(notifications)
  // Website yang sudah ditakedown tidak dapat dibuatkan tagihan baru.
  const regularPages = pages.filter(
    (page) => page.domain_type !== "lpf" && page.status !== "taken_down"
  )
  const [billingPageId, setBillingPageId] = useState(
    regularPages[0]?.id || ""
  )
  const [billingDuration, setBillingDuration] = useState(1)
  const [billingBusy, setBillingBusy] = useState(false)

  const avatar = user.name.trim().charAt(0).toUpperCase() || "U"

  useEffect(() => {
    setNotificationItems(notifications)
  }, [notifications])

  useEffect(() => {
    const tab = searchParams.get("tab")
    if (tab && ["Overview", "My Landing Pages", "My Domains", "My Orders", "Notification Center"].includes(tab)) {
      setActive(tab)
    }
    const pageId = searchParams.get("page")
    if (pageId) setSelectedDomainId(pageId)
    if (searchParams.get("draftLimit") === "1") {
      setActive("My Landing Pages")
      setToast("Kuota lima draft aktif sudah penuh. Hapus atau ajukan draft untuk membuka slot.")
      window.setTimeout(() => setToast(""), 3500)
    }
  }, [searchParams])

  const counts = useMemo(
    () => ({
      total: pages.filter((page) => !page.deleted_at).length,
      published: pages.filter((page) => !page.deleted_at && page.status === "published").length,
      draft: pages.filter((page) => !page.deleted_at && page.status === "draft").length,
      pending: pages.filter((page) => !page.deleted_at && page.status === "pending_review").length,
    }),
    [pages]
  )

  const pageGroups = useMemo(
    () => [
      {
        key: "drafts",
        title: "Draft & perlu perbaikan",
        description: "Draft dan pengajuan ditolak yang dapat diperbaiki.",
        pages: pages.filter((page) => !page.deleted_at && ["draft", "rejected"].includes(page.status)),
      },
      {
        key: "submitted",
        title: "Submitted / menunggu review",
        description: "Ajuan yang sedang menunggu pemeriksaan Admin.",
        pages: pages.filter((page) => !page.deleted_at && page.status === "pending_review"),
      },
      {
        key: "history",
        title: "Riwayat website",
        description: "Website yang pernah tayang atau sudah diturunkan.",
        pages: pages.filter((page) =>
          Boolean(page.deleted_at)
          || !["draft", "rejected", "pending_review"].includes(page.status)
        ),
      },
    ],
    [pages]
  )

  const lifecycleByPage = useMemo(() => {
    const grouped = new Map<string, CustomerLifecycleEvent[]>()
    for (const event of lifecycleHistory) {
      const current = grouped.get(event.landing_page_id) || []
      current.push(event)
      grouped.set(event.landing_page_id, current)
    }
    return grouped
  }, [lifecycleHistory])

  const domains = pages.filter((page) => !page.deleted_at && page.slug && page.status === "published")
  const draftLimitReached = counts.draft >= MAX_DRAFT_SLOTS
  const selectedDomain = domains.find((page) => page.id === selectedDomainId) || null
  const selectedDomainAddress = selectedDomain ? getDomain(selectedDomain) : null

  const unreadNotificationCount = notificationItems.filter((item) => !item.read_at).length

  async function logout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.assign("/login")
  }

  function announce(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(""), 3500)
  }

  async function markNotificationRead(id: string) {
    const supabase = createClient()
    try {
      const { data, error } = await supabase.rpc("mark_user_notification_read", {
        p_notification_id: id,
      })
      if (error) throw error
      if (data !== true) {
        announce("Notifikasi tidak ditemukan atau tidak dapat diperbarui.")
        return
      }
      const readAt = new Date().toISOString()
      setNotificationItems((current) =>
        current.map((item) => item.id === id ? { ...item, read_at: readAt } : item)
      )
    } catch (error) {
      console.error("Could not mark notification read", error)
      announce("Status baca notifikasi gagal diperbarui.")
    }
  }

  async function markAllNotificationsRead() {
    const supabase = createClient()
    try {
      const { error } = await supabase.rpc("mark_all_user_notifications_read")
      if (error) throw error
      const readAt = new Date().toISOString()
      setNotificationItems((current) =>
        current.map((item) => item.read_at ? item : { ...item, read_at: readAt })
      )
    } catch (error) {
      console.error("Could not mark all notifications read", error)
      announce("Status baca notifikasi gagal diperbarui.")
    }
  }

  async function copyDomainAddress(page: CustomerLandingPage) {
    const address = getDomain(page)
    if (!address) {
      announce("Alamat domain belum tersedia.")
      return
    }
    try {
      await navigator.clipboard.writeText(`https://${address}`)
      announce("URL website berhasil disalin.")
    } catch (error) {
      console.error("Could not copy published domain URL", error)
      announce("URL tidak dapat disalin. Salin alamat website secara manual.")
    }
  }

  async function createBillingOrder() {
    if (!billingPageId) {
      announce("Buat website terlebih dahulu sebelum memilih paket.")
      return
    }

    setBillingBusy(true)

    try {
      const supabase = createClient()
      const { data, error } = await supabase.rpc(
        "create_subscription_order",
        {
          p_landing_page_id: billingPageId,
          p_duration_months: billingDuration,
        }
      )

      if (error) throw error

      const amount = Number(data?.amount || 0).toLocaleString("id-ID")
      announce(`Tagihan Rp${amount} berhasil dibuat.`)
      window.location.reload()
    } catch (error) {
      announce(
        error instanceof Error
          ? error.message
          : "Gagal membuat tagihan."
      )
    } finally {
      setBillingBusy(false)
    }
  }

  async function uploadPaymentProof(orderId: string, file: File) {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ]

    if (!allowed.includes(file.type)) {
      announce("Bukti pembayaran harus JPG, PNG, WebP, atau PDF.")
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      announce("Ukuran bukti pembayaran maksimal 5 MB.")
      return
    }

    setBillingBusy(true)

    try {
      const supabase = createClient()
      const extension =
        file.type === "application/pdf"
          ? "pdf"
          : file.type === "image/jpeg"
            ? "jpg"
            : file.type === "image/png"
              ? "png"
              : "webp"

      const path =
        `${user.id}/${orderId}/${Date.now()}.${extension}`

      const { error: uploadError } = await supabase.storage
        .from("payment-proofs")
        .upload(path, file, {
          upsert: false,
          contentType: file.type,
        })

      if (uploadError) throw uploadError

      const { error: submitError } = await supabase.rpc(
        "submit_subscription_payment",
        {
          p_order_id: orderId,
          p_proof_path: path,
        }
      )

      if (submitError) throw submitError

      announce("Bukti pembayaran terkirim. Menunggu konfirmasi Admin.")
      window.location.reload()
    } catch (error) {
      announce(
        error instanceof Error
          ? error.message
          : "Gagal mengirim bukti pembayaran."
      )
    } finally {
      setBillingBusy(false)
    }
  }

  async function withdrawSubmission(page: CustomerLandingPage) {
    const confirmed = window.confirm(
      `Tarik pengajuan "${page.title}" dan lanjutkan pengeditan?`
    )

    if (!confirmed) return

    const supabase = createClient()
    const { error } = await supabase.rpc("withdraw_landing_page", {
      p_page_id: page.id,
    })

    if (error) {
      announce(`Gagal menarik pengajuan: ${error.message}`)
      return
    }

    window.location.assign(`/dashboard/editor/${page.id}`)
  }

  async function deleteDraft(page: CustomerLandingPage) {
    const confirmed = window.confirm(
      `Hapus draft "${page.title}"? Draft akan dihapus dari daftar website Anda dan tindakan ini tidak dapat dibatalkan dari Dashboard.`
    )

    if (!confirmed) return

    const supabase = createClient()
    const { error } = await supabase.rpc("delete_own_draft_landing_page", {
      p_page_id: page.id,
    })

    if (error) {
      announce(`Gagal menghapus draft: ${error.message}`)
      return
    }

    announce("Draft berhasil dihapus.")
    window.location.reload()
  }

  async function takedownWebsite(page: CustomerLandingPage) {
    const confirmed = window.confirm(
      `Takedown website "${page.title}"? Website akan dinonaktifkan dan seluruh sisa masa kontrak yang belum digunakan akan hangus. Tindakan ini tidak dapat dibatalkan.`
    )

    if (!confirmed) return

    const typedConfirmation = window.prompt(
      `Untuk melanjutkan, ketik persis:\n${TAKEDOWN_CONFIRMATION}`
    )

    if (typedConfirmation !== TAKEDOWN_CONFIRMATION) {
      if (typedConfirmation !== null) {
        announce("Konfirmasi tidak cocok. Takedown dibatalkan.")
      }
      return
    }

    const supabase = createClient()
    const { error } = await supabase.rpc("owner_takedown_landing_page", {
      p_page_id: page.id,
      p_confirmation: TAKEDOWN_CONFIRMATION,
    })

    if (error) {
      announce(`Gagal melakukan takedown: ${error.message}`)
      return
    }

    announce("Website berhasil ditakedown. Sisa kontrak telah dinyatakan hangus.")
    window.location.reload()
  }

  const navItems = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "My Landing Pages", icon: Globe2 },
    { label: "My Domains", icon: ExternalLink },
    { label: "My Orders", icon: FileImage },
    { label: "Notification Center", icon: Bell },
    { label: "Profile", icon: UserRound, href: "/dashboard/profile" },
    { label: "Referral Center", icon: Link2, href: "/dashboard/referral" },
    { label: "Membership", icon: Check, href: "/dashboard/membership" },
    { label: "Help Center", icon: CircleHelp, href: "/help" },
  ]

  return (
    <main className="dashboard-shell">
      <aside
        className={`dashboard-sidebar ${mobileNav ? "sidebar-open" : ""}`}
      >
        <Link href="/" className="brand dashboard-brand">
          <Image
            src="/tpw_new_0.png"
            alt=""
            width={32}
            height={32}
            className="brand-mark-image"
          />
          <span className="brand-name">
            TPW<span>—LP</span>
          </span>
        </Link>

        <button className="workspace-switch">
          <span className="workspace-avatar">{avatar}</span>
          <span>
            <strong>{user.name}&apos;s workspace</strong>
            <small>Personal workspace</small>
          </span>
          <ChevronDown size={15} />
        </button>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="dash-nav" aria-label="Dashboard navigation">
          {navItems.map(({ label, icon: Icon, href }) =>
            href ? (
              <Link
                key={label}
                href={href}
                className="dash-nav-link"
                onClick={() => setMobileNav(false)}
              >
                <Icon size={18} />
                {label}
              </Link>
            ) : (
              <button
                key={label}
                className={active === label ? "active" : ""}
                onClick={() => {
                  setActive(label)
                  setMobileNav(false)
                }}
              >
                <Icon size={18} />
                {label}
                {label === "My Landing Pages" && (
                  <span className="nav-count">{pages.length}</span>
                )}
                {label === "Notification Center" && unreadNotificationCount > 0 && (
                  <span className="nav-count">{unreadNotificationCount}</span>
                )}
              </button>
            )
          )}

          {user.isAdmin && (
            <button
              onClick={() => window.location.assign("/admin")}
            >
              <Settings2 size={18} />
              Admin Console
            </button>
          )}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-icon">
              <CircleHelp size={17} />
            </span>
            <strong>Butuh bantuan?</strong>
            <p>Tim kami siap membantu perjalanan digitalmu.</p>
            <a href="mailto:hello@tpw.id">
              Hubungi kami <ArrowUpRight size={13} />
            </a>
          </div>

          <button className="sidebar-logout" onClick={logout}>
            <LogOut size={17} />
            Keluar
          </button>

          <div className="sidebar-user">
            <div className="user-avatar">{avatar}</div>
            <div>
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
            <Settings2 size={17} />
          </div>
        </div>
      </aside>

      {mobileNav && (
        <button
          className="mobile-overlay"
          aria-label="Tutup navigasi"
          onClick={() => setMobileNav(false)}
        />
      )}

      <section className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            className="mobile-menu"
            aria-label="Buka navigasi"
            onClick={() => setMobileNav(!mobileNav)}
          >
            {mobileNav ? <X /> : <Menu />}
          </button>

          <div className="breadcrumb">
            Workspace <span>/</span> <strong>{active}</strong>
          </div>

          <div className="topbar-actions">
            <button
              className="icon-button"
              aria-label={`Notifikasi, ${unreadNotificationCount} belum dibaca`}
              onClick={() => setActive("Notification Center")}
            >
              <Bell size={18} />
              {unreadNotificationCount > 0 && (
                <span aria-hidden="true" className="nav-count">
                  {unreadNotificationCount}
                </span>
              )}
            </button>
            <div className="topbar-avatar">{avatar}</div>
          </div>
        </header>

        <div className="dashboard-content">
          {["Overview", "My Landing Pages", "My Domains", "My Orders"].includes(active) ? (
            <>
              <div className="dashboard-greeting">
                <div>
                  <div className="section-tag">YOUR DIGITAL WORKSPACE</div>
                  <h1>
                    {active === "Overview" ? <>Welcome back, <span>{user.name}.</span></>
                      : active === "My Landing Pages" ? <>My Landing <span>Pages.</span></>
                        : active === "My Domains" ? <>My <span>Domains.</span></>
                          : <>My <span>Orders.</span></>}
                  </h1>
                  <p>{active === "My Orders"
                    ? "Kelola tagihan, bukti pembayaran, dan masa aktif."
                    : active === "My Domains"
                      ? "Buka, salin, dan unduh QR untuk website yang sudah dipublikasikan."
                      : "Kelola website dan identitas digitalmu."}</p>
                </div>
              </div>

              {active === "Overview" && <div className="dashboard-stats">
                <div className="stat-card">
                  <span>TOTAL LANDING PAGE</span>
                  <strong>{String(counts.total).padStart(2, "0")}</strong>
                  <small>
                    <Globe2 size={13} /> Data akunmu
                  </small>
                </div>

                <div className="stat-card">
                  <span>SUDAH DIPUBLIKASIKAN</span>
                  <strong>{String(counts.published).padStart(2, "0")}</strong>
                  <small>
                    <span className="status-dot" />
                    Website aktif
                  </small>
                </div>

                <div className="stat-card stat-highlight">
                  <span>DRAFT AKTIF</span>
                  <strong>{String(counts.draft).padStart(2, "0")}</strong>
                  <small>Maksimal {MAX_DRAFT_SLOTS} draft; ajuan pending dihitung terpisah ({counts.pending}/{MAX_PENDING_SUBMISSIONS})</small>
                </div>
              </div>}

              {active === "Overview" && (
                <section className="template-picker-section" style={{ marginBottom: 28 }}>
                  <div className="pages-heading">
                    <div>
                      <h2>Pilih Template</h2>
                      <p>Lihat panduan yang tersedia sebelum mulai membuat website.</p>
                    </div>
                    <Link href="/dashboard/template-preview" className="page-open page-edit-link">
                      Semua Template <ArrowUpRight size={16} />
                    </Link>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
                    {DASHBOARD_TEMPLATES.map((template) => (
                      <article key={template.key} className="stat-card" style={{ minHeight: 150 }}>
                        <span>TEMPLATE</span>
                        <strong style={{ fontSize: 20 }}>{template.label}</strong>
                        <small style={{ whiteSpace: "normal", lineHeight: 1.5 }}>{template.description}</small>
                        <Link
                          href={`/dashboard/template-preview?template=${template.key}`}
                          className="page-open page-edit-link"
                          style={{ marginTop: 16, width: "fit-content" }}
                        >
                          Preview Template <ArrowUpRight size={15} />
                        </Link>
                        {draftLimitReached ? (
                          <button
                            type="button"
                            className="page-open page-edit-link"
                            style={{ marginTop: 8, width: "fit-content" }}
                            disabled
                            title="Kuota lima draft aktif sudah penuh"
                          >
                            Draft penuh
                          </button>
                        ) : (
                          <Link
                            href={`/dashboard/editor/new?template=${template.key}`}
                            className="page-open page-edit-link"
                            style={{ marginTop: 8, width: "fit-content" }}
                          >
                            Gunakan Template <ArrowRight size={15} />
                          </Link>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {active === "My Landing Pages" && <section className="pages-section">
                <div className="pages-heading">
                  <div>
                    <h2>My Landing Pages</h2>
                    <p>
                      {pages.length} website tersimpan di akunmu.
                    </p>
                  </div>
                  <span className="dashboard-review-count">
                    {counts.pending} menunggu review
                  </span>
                </div>

                {pages.length === 0 ? (
                  <div className="dashboard-empty">
                    <Globe2 size={26} />
                    <strong>Belum ada landing page.</strong>
                    <p>Pilih template untuk memulai website pertamamu.</p>
                  </div>
                ) : (
                  <div className="pages-list">
                    {pageGroups.map((group) => (
                      <section key={group.key} style={{ marginBottom: 24 }}>
                        <div className="pages-heading">
                          <div>
                            <h2>{group.title}</h2>
                            <p>{group.description}</p>
                          </div>
                          <span className="dashboard-review-count">{group.pages.length}</span>
                        </div>
                        {group.pages.length === 0 ? (
                          <p className="domain-empty">Belum ada website pada bagian ini.</p>
                        ) : (
                          <div className="pages-list">
                            {group.pages.map((page) => {
                      const deleted = Boolean(page.deleted_at)
                      const editable = !deleted && ["draft", "rejected", "taken_down"].includes(page.status)
                      const deletable = !deleted && ["draft", "rejected"].includes(page.status)
                      const pageHistory = lifecycleByPage.get(page.id) || []
                      const latestSubmission = pageHistory.find((event) =>
                        ["submitted", "resubmitted"].includes(event.event_type)
                      )

                      const domain = getDomain(page)

                      return (
                        <article className="page-row" key={page.id}>
                          <div
                            className={`page-thumbnail ${
                              page.template_key === "digital-menu"
                                ? "page-thumb-two"
                                : page.template_key === "business-profile"
                                  ? "page-thumb-three"
                                  : "page-thumb-one"
                            }`}
                          >
                            <span>TPW—LP</span>
                            <b>
                              {templateNames[page.template_key] ||
                                page.template_key}
                            </b>
                          </div>

                          <div className="page-detail">
                            <span className="page-category">
                              {templateNames[page.template_key] ||
                                page.template_key}
                            </span>
                            <h3>{page.title}</h3>
                            <span className="page-date">
                              Dibuat {formatDate(page.created_at)}
                            </span>
                            {domain && (
                              <span className="page-date">
                                {domain}
                              </span>
                            )}
                            {page.review_note && (
                              <span className="page-date">
                                Catatan review: {page.review_note}
                              </span>
                            )}
                            {latestSubmission && (
                              <span className="page-date">
                                Ajuan terakhir {formatDate(latestSubmission.created_at)}
                              </span>
                            )}
                            {deleted && page.deleted_at && (
                              <span className="page-date">
                                Dihapus {formatDate(page.deleted_at)}
                              </span>
                            )}
                            {page.status === "pending_review" && !deleted && (
                              <span className="page-date">
                                Sedang diperiksa Admin; status dan hasil review tercatat pada riwayat.
                              </span>
                            )}
                            {pageHistory.length > 0 && (
                              <details className="page-lifecycle-history">
                                <summary>Lihat riwayat ({pageHistory.length})</summary>
                                <ul>
                                  {pageHistory.map((event) => (
                                    <li key={event.id}>
                                      <strong>{statusNames[event.event_type] || event.event_type}</strong>
                                      {" · "}{formatDate(event.created_at)}
                                      {event.reason ? ` · ${event.reason}` : ""}
                                    </li>
                                  ))}
                                </ul>
                              </details>
                            )}
                          </div>

                          <span
                            className={`page-status status-${page.status}`}
                          >
                            <i />
                            {deleted
                              ? "Dihapus"
                              : page.status === "draft" && page.review_note
                              ? "Perlu Perbaikan"
                              : statusNames[page.status] || page.status}
                          </span>

                          <div
                            className="page-row-actions"
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "flex-end",
                              flexWrap: "wrap",
                              gap: 8,
                            }}
                          >
                            {!deleted&&<Link
                              href={`/dashboard/preview/${page.id}`}
                              className="page-open page-edit-link"
                              aria-label={`Preview ${page.title}`}
                            >
                              <span>Preview</span>
                              <ExternalLink size={16} />
                            </Link>}
                            {editable && page.status !== "pending_review" && (
                              <Link
                                href={`/dashboard/editor/${page.id}`}
                                className="page-open page-edit-link"
                                aria-label={`Edit ${page.title}`}
                                title="Edit website"
                              >
                                <span>Edit Website</span>
                                <ArrowUpRight size={17} />
                              </Link>
                            )}
                            {editable && deletable && (
                                <button
                                  type="button"
                                  className="page-open page-edit-link page-delete-action"
                                  onClick={() => deleteDraft(page)}
                                  title="Hapus draft ini"
                                >
                                  <span>Hapus Draft</span>
                                </button>
                            )}

                            {page.status === "pending_review" && (
                              <button
                                type="button"
                                className="page-open page-edit-link"
                                onClick={() => withdrawSubmission(page)}
                                title="Tarik pengajuan dan lanjutkan pengeditan"
                              >
                                <span>Tarik & Edit</span>
                                <ArrowUpRight size={17} />
                              </button>
                            )}

                            {page.status === "published" && (
                              <>
                                {domain&&<a
                                  href={`https://${domain}`}
                                  className="page-open page-edit-link"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <span>Buka Website</span><ExternalLink size={16}/>
                                </a>}
                                <Link
                                  href={`/dashboard?tab=My%20Domains&page=${page.id}`}
                                  className="page-open page-edit-link"
                                >
                                  Detail Domain
                                </Link>
                                <button
                                  type="button"
                                  className="page-open page-edit-link page-takedown-action"
                                  onClick={() => takedownWebsite(page)}
                                  title="Nonaktifkan website dan hanguskan sisa kontrak"
                                >
                                  <span>Takedown Website</span>
                                </button>
                              </>
                            )}

                            {page.status === "taken_down" && !deleted && (
                              <span
                                className="page-open page-status-marker"
                                title="Website sudah diturunkan dan kontrak dihentikan"
                              >
                                <span>Tidak Aktif</span>
                              </span>
                            )}
                          </div>
                        </article>
                      )
                            })}
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                )}

                <section className="create-website-card">
                  <div>
                    <span className="section-tag">
                      START YOUR DIGITAL PRESENCE
                    </span>
                    <h2>Website Anda, dimulai dari sini.</h2>
                    <p>
                      Buat website sendiri dengan memilih salah satu panduan
                      desain, lalu sesuaikan isi dan tampilannya sesuai kebutuhan.
                    </p>
                    <small>
                      Draft aktif: {counts.draft}/{MAX_DRAFT_SLOTS}
                      {" · "}
                      Ajuan menunggu review: {counts.pending}/{MAX_PENDING_SUBMISSIONS}
                    </small>
                  </div>

                  {draftLimitReached ? (
                    <button className="button" type="button" disabled>
                      Draft Penuh ({MAX_DRAFT_SLOTS}/{MAX_DRAFT_SLOTS})
                    </button>
                  ) : (
                    <Link
                      href="/dashboard/editor/new"
                      className="button"
                    >
                      <Plus size={17} />
                      Buat Web Anda
                      <ArrowRight size={17} />
                    </Link>
                  )}
                </section>
              </section>}

              <section
                className="dashboard-bottom dashboard-billing-domain"
                style={{
                  display: active === "My Orders" || active === "My Domains" ? "grid" : "none",
                  gridTemplateColumns: "minmax(0, 1fr)",
                }}
              >
                <div
                  id="billing"
                  className="billing-panel"
                  style={{ display: active === "My Orders" ? "block" : "none" }}
                >
                  <div className="billing-panel-heading">
                    <div>
                      <span className="section-tag">PAKET & PEMBAYARAN</span>
                      <h2>Langganan Website</h2>
                    </div>
                  </div>

                  {subscriptions.length > 0 && (
                    <div className="billing-active-list">
                      {subscriptions.map((subscription) => {
                        const page = pages.find(
                          (item) => item.id === subscription.landing_page_id
                        )

                        return (
                          <div className="billing-active-row" key={subscription.id}>
                            <div>
                              <strong>{page?.title || "Website Anda"}</strong>
                              <small>
                                Aktif sampai {formatDate(subscription.expires_at)}
                              </small>
                            </div>
                            <span className={
                              subscription.status === "active"
                                ? "billing-paid"
                                : "billing-pending"
                            }>
                              {subscription.status === "active"
                                ? "Aktif"
                                : subscription.status}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  <div className="billing-order-form">
                    <label htmlFor="billing-page">Pilih website</label>
                    <select
                      id="billing-page"
                      value={billingPageId}
                      onChange={(event) => setBillingPageId(event.target.value)}
                      disabled={regularPages.length === 0 || billingBusy}
                    >
                      {regularPages.length === 0 ? (
                        <option value="">Belum ada website reguler</option>
                      ) : (
                        regularPages.map((page) => (
                          <option key={page.id} value={page.id}>
                            {page.title}
                          </option>
                        ))
                      )}
                    </select>

                    <label htmlFor="billing-duration">Pilih masa berlangganan</label>
                    <select
                      id="billing-duration"
                      value={billingDuration}
                      onChange={(event) =>
                        setBillingDuration(Number(event.target.value))
                      }
                      disabled={billingBusy}
                    >
                      <option value={1}>1 bulan — Rp50.000</option>
                      <option value={3}>3 bulan — Rp125.000</option>
                      <option value={6}>6 bulan — Rp250.000</option>
                    </select>

                    <button
                      type="button"
                      className="billing-create-button"
                      onClick={createBillingOrder}
                      disabled={billingBusy || regularPages.length === 0}
                    >
                      {billingBusy ? "Memproses..." : "Buat Tagihan"}
                      <ArrowRight size={15}/>
                    </button>
                  </div>

                  {orders.some((order) =>
                    ["pending_payment", "rejected"].includes(order.status)
                  ) ? (
                    <div className="billing-qris-panel">
                      <div className="billing-qris-heading">
                        <strong>Pembayaran DANA QRIS</strong>
                        <span>TPW STORE</span>
                      </div>

                      <p>
                        Silakan membayar sesuai dengan pilihan paket Anda.
                      </p>

                      <img
                        src="/tpw-store-qris.jpeg"
                        alt="QRIS resmi DANA TPW Store"
                        className="billing-qris-image"
                      />

                      <p className="billing-qris-note">
                        Pindai QRIS menggunakan aplikasi pembayaran Anda.
                        Pastikan nominal sesuai tagihan, lalu unggah bukti
                        pembayaran di bawah rincian tagihan.
                      </p>
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="billing-instruction">
                      Silakan pilih website dan paket berlangganan.
                      QRIS pembayaran akan ditampilkan setelah tagihan dibuat.
                    </div>
                  ) : (
                    <div className="billing-instruction">
                      Bukti pembayaran telah dikirim atau seluruh tagihan
                      telah lunas. Periksa status transaksi pada riwayat
                      pembayaran Anda.
                    </div>
                  )}

                  <div className="billing-history">
                    <div className="billing-history-heading">
                      <strong>Tagihan dan Pembayaran</strong>
                      <span>{orders.length} tagihan</span>
                    </div>

                    {orders.length === 0 ? (
                      <p className="billing-empty">
                        Belum ada tagihan. Pilih website dan paket untuk memulai.
                      </p>
                    ) : (
                      orders.map((order) => {
                        const payment = payments.find(
                          (item) => item.order_id === order.id
                        )
                        const page = pages.find(
                          (item) => item.id === order.landing_page_id
                        )

                        const amount = new Intl.NumberFormat("id-ID", {
                          style: "currency",
                          currency: "IDR",
                          maximumFractionDigits: 0,
                        }).format(order.amount)

                        return (
                          <article className="billing-order-row" key={order.id}>
                            <div className="billing-order-top">
                              <div>
                                <strong>{page?.title || "Website"}</strong>
                                <small>
                                  {order.duration_months} bulan · {formatDate(order.created_at)}
                                </small>
                              </div>
                              <strong className="billing-amount">{amount}</strong>
                            </div>

                            <div className="billing-order-bottom">
                              {order.status === "paid" ? (
                                <span className="billing-paid">
                                  Lunas
                                  {order.period_end
                                    ? ` · Aktif sampai ${formatDate(order.period_end)}`
                                    : ""}
                                </span>
                              ) : order.status === "payment_submitted" ? (
                                <span className="billing-pending">
                                  Menunggu konfirmasi Admin
                                </span>
                              ) : order.status === "rejected" ? (
                                <span className="billing-rejected">
                                  Pembayaran perlu diperbaiki
                                </span>
                              ) : (
                                <span className="billing-pending">
                                  Belum lunas
                                </span>
                              )}
                            </div>

                            {payment?.rejection_note && (
                              <p className="billing-rejection-note">
                                Catatan Admin: {payment.rejection_note}
                              </p>
                            )}

                            {(order.status === "pending_payment" ||
                              order.status === "rejected") && (
                              <label className="billing-proof-button">
                                <FileImage size={14}/>
                                {payment?.status === "rejected"
                                  ? "Kirim ulang bukti pembayaran"
                                  : "Unggah bukti transfer"}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  disabled={billingBusy}
                                  onChange={(event) => {
                                    const file = event.currentTarget.files?.[0]
                                    if (file) {
                                      void uploadPaymentProof(order.id, file)
                                    }
                                    event.currentTarget.value = ""
                                  }}
                                />
                              </label>
                            )}
                          </article>
                        )
                      })
                    )}
                  </div>
                </div>

                <div
                  className="domain-panel"
                  style={{ display: active === "My Domains" ? "block" : "none" }}
                >
                  <div className="domain-panel-heading">
                    <div>
                      <span className="section-tag">YOUR WEBSITE ADDRESS</span>
                      <h2>Domain Anda</h2>
                    </div>
                    <Link2 size={18}/>
                  </div>

                  {domains.length === 0 ? (
                    <p className="domain-empty">
                      Alamat website akan muncul setelah Anda membuat website.
                    </p>
                  ) : (
                    <div className="domain-scroll">
                      {domains.map((page) => {
                        const address = getDomain(page)

                        return (
                          <div className="domain-row" key={page.id}>
                            <div>
                              {page.status === "published" && address ? (
                                <a
                                  className="domain-link"
                                  href={`https://${address}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={`Buka ${address}`}
                                  aria-label={`Buka website ${page.title} di ${address}`}
                                >
                                  <span>{address}</span>
                                  <ExternalLink size={13} aria-hidden="true" />
                                </a>
                              ) : (
                                <strong>{address}</strong>
                              )}
                              <small>{page.title}</small>
                              <button
                                type="button"
                                className="page-open page-edit-link"
                                style={{ marginTop: 8, width: "fit-content" }}
                                onClick={() => setSelectedDomainId(page.id)}
                              >
                                Detail domain
                              </button>
                            </div>
                            <span
                              className={
                                page.status === "published"
                                  ? "domain-active"
                                  : "domain-pending"
                              }
                            >
                              {page.status === "published"
                                ? "Published"
                                : page.status === "pending_review"
                                  ? "Menunggu review"
                                  : page.status === "taken_down"
                                    ? "Diturunkan"
                                    : "Belum tayang"}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {selectedDomain && selectedDomainAddress && (
                    <div className="domain-detail" style={{ marginTop: 20, paddingTop: 18, borderTop: "1px solid #ffffff20" }}>
                      <span className="section-tag">DOMAIN DETAIL</span>
                      <h3 style={{ margin: "8px 0" }}>{selectedDomain.title}</h3>
                      <a
                        className="domain-link"
                        href={`https://${selectedDomainAddress}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        https://{selectedDomainAddress} <ExternalLink size={13} />
                      </a>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
                        <button type="button" className="page-open page-edit-link" onClick={() => void copyDomainAddress(selectedDomain)}>
                          <Copy size={14} /> Salin URL
                        </button>
                        <a
                          className="page-open page-edit-link"
                          href={`/api/qr?data=${encodeURIComponent(`https://${selectedDomainAddress}`)}`}
                          download={`${selectedDomain.slug}-qr.png`}
                        >
                          <Download size={14} /> Unduh QR
                        </a>
                      </div>
                      <div style={{ marginTop: 16 }}>
                        <img
                          src={`/api/qr?data=${encodeURIComponent(`https://${selectedDomainAddress}`)}`}
                          alt={`QR code untuk ${selectedDomainAddress}`}
                          width={180}
                          height={180}
                          style={{ display: "block", background: "#fff", borderRadius: 8, padding: 8 }}
                        />
                      </div>
                      <p className="domain-footnote">
                        Screenshot halaman belum tersedia; QR mengarah langsung ke website terpublikasi.
                      </p>
                    </div>
                  )}

                  <p className="domain-footnote">
                    Reguler: alamat.tpw.my.id · LPF: alamat-lpf.tpw.my.id
                  </p>
                </div>
              </section>
            </>
          ) : active === "My Orders" ? (
            <div className="simple-section">
              <div className="section-tag">YOUR SUBSCRIPTION</div>
              <h1>My <span>Orders.</span></h1>
              <p className="page-lead">
                Riwayat paket, pembayaran, dan masa aktif.
              </p>

              {orders.length === 0 ? (
                <div className="dashboard-empty">
                  <FileImage size={26} />
                  <strong>Belum ada tagihan.</strong>
                  <p>
                    Buat tagihan dari Dashboard setelah memiliki website.
                  </p>
                </div>
              ) : (
                <div className="billing-history">
                  {orders.map((order) => {
                    const payment = payments.find(
                      (item) => item.order_id === order.id
                    )
                    const page = pages.find(
                      (item) => item.id === order.landing_page_id
                    )
                    const amount = new Intl.NumberFormat("id-ID", {
                      style: "currency",
                      currency: "IDR",
                      maximumFractionDigits: 0,
                    }).format(order.amount)

                    return (
                      <article className="billing-order-row" key={order.id}>
                        <div className="billing-order-top">
                          <div>
                            <strong>{page?.title || "Website"}</strong>
                            <small>
                              {order.duration_months} bulan · {formatDate(order.created_at)}
                            </small>
                          </div>
                          <strong className="billing-amount">{amount}</strong>
                        </div>

                        <div className="billing-order-bottom">
                          {order.status === "paid" ? (
                            <span className="billing-paid">
                              Lunas
                              {order.period_end
                                ? ` · Aktif sampai ${formatDate(order.period_end)}`
                                : ""}
                            </span>
                          ) : order.status === "payment_submitted" ? (
                            <span className="billing-pending">
                              Menunggu konfirmasi Admin
                            </span>
                          ) : order.status === "rejected" ? (
                            <span className="billing-rejected">
                              Pembayaran perlu diperbaiki
                            </span>
                          ) : (
                            <span className="billing-pending">
                              Belum lunas
                            </span>
                          )}
                        </div>

                        {payment?.rejection_note && (
                          <p className="billing-rejection-note">
                            Catatan Admin: {payment.rejection_note}
                          </p>
                        )}

                        {(order.status === "pending_payment" ||
                          order.status === "rejected") && (
                          <label className="billing-proof-button">
                            <FileImage size={14} />
                            {payment?.status === "rejected"
                              ? "Kirim ulang bukti pembayaran"
                              : "Unggah bukti transfer"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,application/pdf"
                              disabled={billingBusy}
                              onChange={(event) => {
                                const file = event.currentTarget.files?.[0]
                                if (file) {
                                  void uploadPaymentProof(order.id, file)
                                }
                                event.currentTarget.value = ""
                              }}
                            />
                          </label>
                        )}
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          ) : active === "Notification Center" ? (
            <section className="simple-section">
              <div className="section-tag">ACCOUNT ACTIVITY</div>
              <h1>Notification <span>Center.</span></h1>
              <p className="page-lead">
                Pembaruan website, pembayaran, dan referral tersimpan di akun Anda.
              </p>
              {notificationItems.some((item) => !item.read_at) && (
                <button type="button" className="page-open page-edit-link" onClick={() => void markAllNotificationsRead()}>
                  Tandai semua dibaca
                </button>
              )}
              {notificationItems.length === 0 ? (
                <div className="dashboard-empty">
                  <Bell size={26} />
                  <strong>Belum ada aktivitas baru.</strong>
                  <p>Pembaruan pengajuan dan pembayaran akan muncul di sini ketika tersedia.</p>
                </div>
              ) : (
                <div className="billing-history" style={{ marginTop: 16 }}>
                  {notificationItems.map((item) => {
                    const isRead = Boolean(item.read_at)
                    return (
                      <article
                        className="billing-order-row"
                        key={item.id}
                        style={{ borderColor: isRead ? undefined : "#c89c6d" }}
                      >
                        <div className="billing-order-top">
                          <div>
                            <strong>{item.title}</strong>
                            <small>{item.message}</small>
                            <small>{formatDate(item.created_at)}</small>
                          </div>
                          {!isRead && <span className="billing-pending">Baru</span>}
                        </div>
                        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                          <Link className="page-open page-edit-link" href={item.target_path}>
                            Lihat detail <ArrowUpRight size={15} />
                          </Link>
                          {!isRead && (
                            <button type="button" className="page-open page-edit-link" onClick={() => void markNotificationRead(item.id)}>
                              Tandai dibaca
                            </button>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          ) : (
            <div className="simple-section">
              <div className="section-tag">ACCOUNT SETTINGS</div>
              <h1>Your <span>Profile.</span></h1>
              <p className="page-lead">Identitas akun TPW-LP.</p>
              <div className="profile-card">
                <div className="profile-avatar">{avatar}</div>
                <div>
                  <span>FULL NAME</span>
                  <strong>{user.name}</strong>
                </div>
                <div>
                  <span>EMAIL ADDRESS</span>
                  <strong>{user.email}</strong>
                </div>
                <div>
                  <span>WHATSAPP</span>
                  <strong>{user.whatsappPhone || "Belum diisi"}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {toast && (
        <div className="toast-message" role="status">
          {toast}
        </div>
      )}
    </main>
  )
}
