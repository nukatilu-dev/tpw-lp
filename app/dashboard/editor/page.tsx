import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default function EditorIndexPage() {
  redirect("/dashboard/editor/new")
}
