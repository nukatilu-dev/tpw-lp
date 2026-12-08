import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

type Action = "publish" | "reject" | "reject_permanently" | "takedown" | "withdraw"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Body permintaan tidak valid." }, { status: 400 })
    }

    const pageId =
      typeof body.pageId === "string" ? body.pageId : ""

    const action = body.action as Action
    const reason =
      typeof body.reason === "string" ? body.reason.trim() : ""
    const editablePaths: unknown[] = Array.isArray(body.editablePaths)
      ? body.editablePaths
      : []

    if (!pageId || !["publish", "reject", "reject_permanently", "takedown", "withdraw"].includes(action)) {
      return NextResponse.json(
        { error: "Parameter tindakan tidak valid." },
        { status: 400 }
      )
    }

    if (
      (action === "reject" || action === "reject_permanently" || action === "takedown") &&
      (!reason || reason.length > 1000)
    ) {
      return NextResponse.json(
        { error: "Alasan wajib diisi dan maksimal 1000 karakter." },
        { status: 400 }
      )
    }
    if (
      action === "reject" &&
      (
        editablePaths.length === 0 ||
        editablePaths.length > 20 ||
        editablePaths.some((path) =>
          typeof path !== "string" || path.length > 200 || !/^[A-Za-z0-9_.-]+$/.test(path)
        )
      )
    ) {
      return NextResponse.json(
        { error: "Daftar field perbaikan tidak valid." },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: "Silakan login kembali." },
        { status: 401 }
      )
    }

    const { data: isAdmin, error: adminError } =
      await supabase.rpc("is_admin")

    if (adminError || !isAdmin) {
      return NextResponse.json(
        { error: "Akses Admin tidak diizinkan." },
        { status: 403 }
      )
    }

    let rpcResult

    if (action === "publish") {
      rpcResult = await supabase.rpc(
        "admin_publish_landing_page",
        { p_page_id: pageId }
      )
    } else if (action === "reject") {
      rpcResult = await supabase.rpc(
        "admin_reject_landing_page",
        {
          p_page_id: pageId,
          p_reason: reason,
          p_editable_paths: editablePaths as string[],
        }
      )
    } else if (action === "reject_permanently") {
      rpcResult = await supabase.rpc(
        "admin_reject_landing_page_permanently",
        {
          p_page_id: pageId,
          p_reason: reason,
        }
      )
    } else if (action === "takedown") {
      rpcResult = await supabase.rpc(
        "admin_takedown_landing_page",
        {
          p_page_id: pageId,
          p_reason: reason,
        }
      )
    } else {
      rpcResult = await supabase.rpc(
        "withdraw_landing_page",
        { p_page_id: pageId }
      )
    }

    if (rpcResult.error) {
      return NextResponse.json(
        { error: rpcResult.error.message },
        { status: 400 }
      )
    }

    const result = rpcResult.data as {
      id?: string
      owner_id?: string
      title?: string
      slug?: string
      status?: string
      reason?: string
    } | null

    const notification = {
      status: "deferred",
      detail: "Notifikasi WhatsApp ditunda untuk versi berikutnya; WAHA tidak digunakan pada v1.0.0.",
    }

    const messages: Record<Action, string> = {
      publish: "Landing page berhasil diterbitkan.",
      reject: "Pengajuan landing page berhasil ditolak.",
      reject_permanently: "Pengajuan landing page ditolak secara permanen.",
      takedown: "Landing page berhasil diturunkan.",
      withdraw: "Pengajuan berhasil ditarik. Website sekarang berstatus Draft.",
    }

    return NextResponse.json({
      success: true,
      message: messages[action],
      result,
      notification,
    })
  } catch (error) {
    console.error("TPW-LP admin action error:", error)

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan server.",
      },
      { status: 500 }
    )
  }
}
