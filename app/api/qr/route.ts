import { NextResponse } from "next/server"
import QRCode from "qrcode"

export const runtime = "nodejs"

/**
 * QR generator for referral and website links (Master Spec L2, L3).
 * Public by design: it only renders the data that is passed to it.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const data = searchParams.get("data")?.slice(0, 1200) || ""
  const rawSize = Number(searchParams.get("size") || 320)
  const size = Number.isFinite(rawSize) ? Math.min(Math.max(rawSize, 120), 640) : 320

  if (!data) {
    return NextResponse.json({ error: "Parameter data wajib diisi." }, { status: 400 })
  }

  try {
    const buffer = await QRCode.toBuffer(data, {
      type: "png",
      width: size,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#14140f", light: "#ffffff" },
    })

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400, immutable",
      },
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal membuat QR." },
      { status: 500 }
    )
  }
}
