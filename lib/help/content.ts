export type HelpTopic = {
  id: string
  title: string
  summary: string
  steps: string[]
}

export type ContextHelp = {
  id: string
  title: string
  body: string
  topics: string[]
}

/** General help center content (Master Spec E3). */
export const GENERAL_HELP: HelpTopic[] = [
  {
    id: "create-website",
    title: "Membuat website",
    summary: "Mulai dari Dashboard, pilih jenis website, lalu mulai mengisi konten.",
    steps: [
      "Buka Dashboard dan tekan tambah website.",
      "Pilih salah satu dari lima jenis template.",
      "Isi judul dan alamat website, lalu simpan draft.",
    ],
  },
  {
    id: "choose-template",
    title: "Memilih template",
    summary: "Pilih jenis website sesuai kebutuhan, bukan berdasarkan istilah teknis.",
    steps: [
      "Business Profile untuk usaha dan UMKM.",
      "Personal CV untuk profil pribadi dan pengalaman.",
      "Digital Menu untuk kedai, restoran, dan kuliner.",
      "Product Catalog untuk katalog produk dan harga.",
      "Creative Portfolio untuk karya dan proyek kreatif.",
    ],
  },
  {
    id: "fill-content",
    title: "Mengisi konten",
    summary: "Klik bagian pada preview untuk mengedit teks dan foto secara langsung.",
    steps: [
      "Klik teks pada preview untuk mengubah isinya.",
      "Klik foto untuk mengunggah gambar dari perangkat.",
      "Gunakan workspace untuk mengatur tema, kontak, dan media sosial.",
    ],
  },
  {
    id: "edit-image",
    title: "Mengedit gambar",
    summary: "Gambar diunggah dari perangkat lalu diatur lewat Image Editor.",
    steps: [
      "Pilih foto (JPG, PNG, atau WebP, maksimal 8 MB).",
      "Atur zoom dan posisi agar pas dengan frame.",
      "Tekan Terapkan Foto untuk menyimpan.",
    ],
  },
  {
    id: "publish",
    title: "Menerbitkan website",
    summary: "Simpan draft, ajukan review, lalu website diterbitkan Admin.",
    steps: [
      "Tekan Ajukan Review setelah konten selesai.",
      "Admin memeriksa dan menerbitkan website.",
      "Website dapat diakses melalui alamat publiknya.",
    ],
  },
  {
    id: "subscription",
    title: "Mengelola transaksi",
    summary: "Pilih paket, bayar, dan unggah bukti pembayaran untuk diverifikasi Admin.",
    steps: [
      "Buka My Orders dan pilih durasi paket.",
      "Transfer sesuai nominal lalu unggah bukti pembayaran.",
      "Masa aktif dimulai setelah Admin memverifikasi pembayaran.",
    ],
  },
  {
    id: "referral",
    title: "Menggunakan referral",
    summary: "Komisi diperoleh dari transaksi valid, bukan dari kunjungan.",
    steps: [
      "Bagikan kode, tautan, atau QR referral Anda.",
      "Ajak orang membuat website melalui identitas referral Anda.",
      "Komisi masuk setelah pembayaran berhasil diverifikasi.",
    ],
  },
  {
    id: "profile",
    title: "Mengelola profil",
    summary: "Atur identitas, kontak, dan tujuan pencairan komisi Anda.",
    steps: [
      "Lengkapi nama, alamat, dan nomor kontak.",
      "Aktifkan WhatsApp agar dapat dihubungi.",
      "Simpan jenis dan nomor e-wallet untuk pencairan komisi.",
    ],
  },
]

/** Contextual help (Master Spec E2). Keyed by page/feature id. */
export const CONTEXT_HELP: Record<string, ContextHelp> = {
  editor: {
    id: "editor",
    title: "Bantuan Editor",
    body: "Klik teks atau foto pada preview untuk mengubahnya. Gunakan workspace untuk tema, konten, galeri, dan kontak.",
    topics: ["fill-content", "edit-image"],
  },
  theme: {
    id: "theme",
    title: "Bantuan Pengaturan Tema",
    body: "Dark, Light, dan Colorful adalah tema utuh. Mengubah satu properti akan menjadikan tema Custom. Reset tema tidak menghapus konten.",
    topics: ["fill-content"],
  },
  image: {
    id: "image",
    title: "Bantuan Unggah Gambar",
    body: "Gambar diunggah dari perangkat. Atur zoom dan posisi sebelum diterapkan; file asli tetap disimpan.",
    topics: ["edit-image"],
  },
  publish: {
    id: "publish",
    title: "Bantuan Publish",
    body: "Website diajukan untuk review, lalu Admin memverifikasi dan menerbitkan. Masa aktif mengikuti transaksi yang berhasil dibayar.",
    topics: ["publish", "subscription"],
  },
  profile: {
    id: "profile",
    title: "Bantuan Profil",
    body: "Profil menjadi pusat identitas dan kontak Anda. Toggle WhatsApp mengatur nomor sebagai kontak aktif tanpa menghapus datanya.",
    topics: ["profile"],
  },
  membership: {
    id: "membership",
    title: "Bantuan Keanggotaan",
    body: "LP adalah keanggotaan reguler. LPF gratis bersyarat dan memerlukan minimal dua akun media sosial yang diverifikasi.",
    topics: ["referral"],
  },
  referral: {
    id: "referral",
    title: "Bantuan Referral",
    body: "Solid Referral ID dipakai untuk semua media promosi. Komisi diberikan dari transaksi valid yang berhasil dibayar.",
    topics: ["referral"],
  },
}

export function findTopic(id: string): HelpTopic | undefined {
  return GENERAL_HELP.find((topic) => topic.id === id)
}
