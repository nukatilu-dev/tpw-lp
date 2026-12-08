"use client"

import { useEffect, useMemo, useState } from "react"
import { makeGuideContent, mergeGuideContent } from "@/components/templates/template-preview-gallery"
import type { CoreTemplateKey } from "@/lib/templates/registry"
import { cloneTemplateMaster, isTemplateMasterDefinition } from "@/lib/templates/master"
import { collectLatestQAResults, createTemplateQACases, isTemplateQAApproved, templateFingerprint, type TemplateQARun } from "@/lib/templates/qa-catalog"

const KEYS: CoreTemplateKey[] = [
    "business-profile",
    "digital-menu",
    "product-catalog",
    "creative-portfolio",
    "personal-cv",
]

const NAMES: Record<CoreTemplateKey, string> = {
    "business-profile": "Business Profile — TPW Tahu Hejo",
    "digital-menu": "Digital Menu — Kedai Sore",
    "product-catalog": "Product Catalog — Sawala Botanika",
    "creative-portfolio": "Creative Portfolio — Karsa Studio",
    "personal-cv": "Personal CV — Nadia Putri",
}

type EditorTab = "master" | "example" | "qa"

function exampleContentFrom(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null
    const content = { ...(value as Record<string, unknown>) }
    delete content.masterDefinition
    delete content.qaRuns
    delete content.masterApproval
    return content
}

function localBlockedRun(templateKey: CoreTemplateKey, masterText: string, exampleText: string, reason: string): TemplateQARun {
    let masterVersion = "unsaved"
    let exampleVersion = "unsaved"
    try { masterVersion = templateFingerprint(JSON.parse(masterText)) } catch { /* Unsaved invalid draft */ }
    try { exampleVersion = templateFingerprint(JSON.parse(exampleText)) } catch { /* Unsaved invalid example */ }
    const now = new Date().toISOString()
    return {
        id: `local-blocked-${Date.now()}`,
        templateKey,
        masterVersion,
        exampleVersion,
        runnerVersion: "1.0.0",
        startedAt: now,
        finishedAt: now,
        status: "BLOCKED",
        approvalEligible: false,
        results: createTemplateQACases(templateKey).map((testCase) => ({
            ...testCase,
            status: "BLOCKED",
            startedAt: now,
            finishedAt: now,
            error: reason,
            evidence: { reason, persistedLocally: true },
        })),
    }
}

export default function TemplateGuideEditor() {
    const [selected, setSelected] = useState<CoreTemplateKey>(KEYS[0])
    const fallback = useMemo(() => makeGuideContent(selected), [selected])
    const fallbackMaster = useMemo(() => cloneTemplateMaster(selected), [selected])
    const [masterText, setMasterText] = useState("")
    const [exampleText, setExampleText] = useState("")
    const [activeTab, setActiveTab] = useState<EditorTab>("master")
    const [reloadVersion, setReloadVersion] = useState(0)
    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [qaRunning, setQaRunning] = useState(false)
    const [qaApproving, setQaApproving] = useState(false)
    const [qaRuns, setQaRuns] = useState<TemplateQARun[]>([])
    const [masterApproval, setMasterApproval] = useState<Record<string, unknown> | null>(null)
    const [qaMessage, setQaMessage] = useState("")
    const [message, setMessage] = useState("")

    useEffect(() => {
        let active = true
        setLoading(true)
        setMessage("")
        fetch(`/api/admin/template-guides?key=${encodeURIComponent(selected)}`, { cache: "no-store" })
            .then(async (response) => {
                const payload = await response.json()
                if (!response.ok) throw new Error(payload.error || "Gagal membaca Master.")
                if (!active) return
                const savedExample = exampleContentFrom(payload.guide?.content)
                const mergedExample = mergeGuideContent(fallback, savedExample ?? {})
                const savedMaster = isTemplateMasterDefinition(payload.masterDefinition, selected)
                    ? payload.masterDefinition
                    : fallbackMaster
                const persistedRuns = Array.isArray(payload.guide?.content?.qaRuns)
                    ? payload.guide.content.qaRuns as TemplateQARun[]
                    : []
                const localRuns = (() => {
                    try {
                        const value = JSON.parse(localStorage.getItem(`tpw-lp-template-qa:${selected}`) ?? "[]")
                        return Array.isArray(value) ? value as TemplateQARun[] : []
                    } catch {
                        return []
                    }
                })()
                setMasterText(JSON.stringify(savedMaster, null, 2))
                setExampleText(JSON.stringify(mergedExample, null, 2))
                setQaRuns([...persistedRuns, ...localRuns.filter((run) => !persistedRuns.some((saved) => saved.id === run.id))].sort((left, right) => left.startedAt.localeCompare(right.startedAt)))
                setMasterApproval(payload.guide?.content?.masterApproval ?? null)
                setQaMessage("")
            })
            .catch((error) => {
                if (!active) return
                setMasterText(JSON.stringify(fallbackMaster, null, 2))
                setExampleText(JSON.stringify(fallback, null, 2))
                setQaRuns([])
                setMasterApproval(null)
                setMessage(error instanceof Error ? error.message : "Gagal membaca Master.")
            })
            .finally(() => {
                if (active) setLoading(false)
            })
        return () => { active = false }
    }, [selected, fallback, fallbackMaster, reloadVersion])

    async function save() {
        let masterDefinition: unknown
        let content: unknown
        try {
            masterDefinition = JSON.parse(masterText)
            content = JSON.parse(exampleText)
        } catch {
            setMessage("Definisi Master dan contoh konten harus berupa JSON yang valid.")
            return
        }
        if (!isTemplateMasterDefinition(masterDefinition, selected)) {
            setMessage("Definisi Master belum lengkap atau key template tidak cocok.")
            return
        }
        if (!content || typeof content !== "object" || Array.isArray(content)) {
            setMessage("Contoh konten harus berupa objek.")
            return
        }

        setSaving(true)
        setMessage("")
        try {
            const response = await fetch("/api/admin/template-guides", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ templateKey: selected, masterDefinition, content }),
            })
            const payload = await response.json()
            if (!response.ok) throw new Error(payload.error || "Gagal menyimpan Master.")
            setMasterText(JSON.stringify(payload.masterDefinition ?? masterDefinition, null, 2))
            const savedExample = exampleContentFrom(payload.guide?.content)
            if (savedExample) setExampleText(JSON.stringify(savedExample, null, 2))
            const persistedRuns = Array.isArray(payload.guide?.content?.qaRuns) ? payload.guide.content.qaRuns as TemplateQARun[] : []
            setQaRuns(persistedRuns)
            setMasterApproval(null)
            setMessage("Master dan contoh konten berhasil disimpan. Approval lama dicabut; jalankan ulang QA.")
        } catch (error) {
            setMessage(error instanceof Error ? error.message : "Gagal menyimpan Master.")
        } finally {
            setSaving(false)
        }
    }

    function persistLocalRun(run: TemplateQARun) {
        const key = `tpw-lp-template-qa:${selected}`
        let current: TemplateQARun[] = []
        try {
            const value = JSON.parse(localStorage.getItem(key) ?? "[]")
            if (Array.isArray(value)) current = value as TemplateQARun[]
        } catch {
            current = []
        }
        if (!current.some((item) => item.id === run.id)) current.push(run)
        localStorage.setItem(key, JSON.stringify(current))
        setQaRuns((runs) => runs.some((item) => item.id === run.id) ? runs : [...runs, run])
    }

    async function runQA(testId?: string) {
        setQaRunning(true)
        setQaMessage("")
        try {
            const response = await fetch("/api/admin/template-guides/qa", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ templateKey: selected, testId }),
            })
            const payload = await response.json()
            if (!response.ok) {
                if (payload.run && Array.isArray(payload.run.results)) {
                    persistLocalRun(payload.run as TemplateQARun)
                    setQaMessage(`${payload.error || "QA berhasil dijalankan tetapi tidak tersimpan ke staging."} Hasil disimpan lokal pada browser ini.`)
                    return
                }
                const blocked = localBlockedRun(selected, masterText, exampleText, payload.error || "QA staging belum tersedia.")
                persistLocalRun(blocked)
                setQaMessage(payload.error || "QA staging belum tersedia.")
                return
            }
            const run = payload.run as TemplateQARun
            setQaRuns((current) => [...current, run])
            setMasterApproval(null)
            setQaMessage(`QA ${run.status}: ${run.results.filter((item) => item.status === "PASS").length} PASS, ${run.results.filter((item) => item.status === "FAIL").length} FAIL, ${run.results.filter((item) => item.status === "BLOCKED").length} BLOCKED, ${run.results.filter((item) => item.status === "N/A").length} N/A.`)
        } catch (error) {
            const detail = error instanceof Error ? error.message : "QA runner tidak tersedia."
            const blocked = localBlockedRun(selected, masterText, exampleText, detail)
            persistLocalRun(blocked)
            setQaMessage(detail)
        } finally {
            setQaRunning(false)
        }
    }

    async function approveMaster() {
        setQaApproving(true)
        setQaMessage("")
        try {
            const response = await fetch("/api/admin/template-guides/qa", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ templateKey: selected }),
            })
            const payload = await response.json()
            if (!response.ok) throw new Error(payload.error || "Approval Master ditolak.")
            setMasterApproval(payload.approval)
            setQaMessage("Template Master berhasil disetujui.")
        } catch (error) {
            setQaMessage(error instanceof Error ? error.message : "Approval Master gagal.")
        } finally {
            setQaApproving(false)
        }
    }

    const latestRun = qaRuns.at(-1)
    const suite = createTemplateQACases(selected)
    const versionsMatch = (() => {
        try {
            const master = JSON.parse(masterText)
            const example = JSON.parse(exampleText)
            return latestRun?.masterVersion === templateFingerprint(master)
                && latestRun.exampleVersion === templateFingerprint(example)
        } catch {
            return false
        }
    })()
    const approvalReady = !!latestRun
        && versionsMatch
        && isTemplateQAApproved(collectLatestQAResults(suite, qaRuns, latestRun.masterVersion, latestRun.exampleVersion))
    const currentResults = latestRun
        ? collectLatestQAResults(suite, qaRuns, latestRun.masterVersion, latestRun.exampleVersion)
        : []

    return (
        <main className="master-admin">
            <div className="master-admin-inner">
                <a className="master-admin-back" href="/admin">← Kembali ke Admin</a>
                <header className="master-admin-header">
                    <div>
                        <p className="master-admin-eyebrow">TPW-LP / TEMPLATE SYSTEM</p>
                        <h1>Template Master</h1>
                    </div>
                    <p>Definisi desain dan contoh visual disimpan bersama per template. Perubahan Master tidak mengubah website pelanggan yang sudah dibuat.</p>
                </header>

                <nav className="master-admin-template-list" aria-label="Pilih Template Master">
                    {KEYS.map((key) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={selected === key}
                            className={selected === key ? "is-selected" : ""}
                            onClick={() => setSelected(key)}
                        >
                            {NAMES[key]}
                        </button>
                    ))}
                </nav>

                <section className="master-admin-editor" aria-label="Definisi dan contoh Master">
                    <div className="master-admin-toolbar">
                        <div className="master-admin-tabs" role="tablist" aria-label="Bagian Template Master">
                            <button type="button" role="tab" aria-selected={activeTab === "master"} className={activeTab === "master" ? "is-active" : ""} onClick={() => setActiveTab("master")}>Definisi Master</button>
                            <button type="button" role="tab" aria-selected={activeTab === "example"} className={activeTab === "example" ? "is-active" : ""} onClick={() => setActiveTab("example")}>Contoh Konten</button>
                            <button type="button" role="tab" aria-selected={activeTab === "qa"} className={activeTab === "qa" ? "is-active" : ""} onClick={() => setActiveTab("qa")}>QA & Approval</button>
                        </div>
                        <div className="master-admin-actions">
                            <button type="button" disabled={loading || saving} onClick={() => setReloadVersion((version) => version + 1)}>Muat ulang</button>
                            <a href={`/dashboard/template-preview?template=${selected}`}>Preview Master</a>
                            <button type="button" className="is-save" disabled={loading || saving} onClick={() => void save()}>{saving ? "Menyimpan..." : "Simpan Master"}</button>
                        </div>
                    </div>

                    {activeTab === "master" ? (
                        <label className="master-admin-json-field">
                            <span>Konfigurasi identitas, layout, sections, theme, field schema, media, komponen bersama, dan interaksi</span>
                            <textarea value={masterText} onChange={(event) => setMasterText(event.target.value)} spellCheck={false} aria-label="Definisi Template Master" />
                        </label>
                    ) : activeTab === "example" ? (
                        <label className="master-admin-json-field">
                            <span>Konten contoh yang dipakai untuk memeriksa tampilan akhir</span>
                            <textarea value={exampleText} onChange={(event) => setExampleText(event.target.value)} spellCheck={false} aria-label="Contoh konten Template Master" />
                        </label>
                    ) : (
                        <section className="master-qa" aria-label="Template QA results">
                            <header className="master-qa-header">
                                <div>
                                    <strong>{latestRun ? `Run ${latestRun.id.slice(0, 8)} · ${latestRun.status}` : "Belum ada hasil QA"}</strong>
                                    <small>{latestRun ? `Master ${latestRun.masterVersion} · ${new Date(latestRun.finishedAt).toLocaleString()}` : "Jalankan Playwright QA pada data staging untuk membuat hasil persisten."}</small>
                                    {masterApproval && <small className="master-qa-approved">Approved · {new Date(String(masterApproval.approvedAt)).toLocaleString()}</small>}
                                </div>
                                <div className="master-qa-actions">
                                    <button type="button" disabled={qaRunning || qaApproving || loading || saving} onClick={() => void runQA()}>{qaRunning ? "Menjalankan Playwright..." : "Run QA"}</button>
                                    <button type="button" className="is-save" disabled={!approvalReady || qaApproving || qaRunning} onClick={() => void approveMaster()}>{qaApproving ? "Approving..." : "Approve Master"}</button>
                                </div>
                            </header>
                            <p className="master-qa-gate">Approval tersedia hanya bila seluruh test wajib berstatus PASS pada versi Master dan contoh konten saat ini. Status BLOCKED, FAIL, atau N/A pada test wajib mengunci approval.</p>
                            {qaMessage && <p className="master-qa-message" role="status">{qaMessage}</p>}
                            {latestRun ? (
                                <>
                                    <div className="master-qa-summary">
                                        {(["PASS", "FAIL", "BLOCKED", "N/A"] as const).map((status) => <span key={status} data-status={status}>{status} {currentResults.filter((result) => result.status === status).length}</span>)}
                                    </div>
                                    <div className="master-qa-results-wrap">
                                        <table className="master-qa-results">
                                            <thead><tr><th>ID</th><th>Tahap</th><th>Test</th><th>Wajib</th><th>Status</th><th>Bukti / Error</th><th>Aksi</th></tr></thead>
                                            <tbody>{currentResults.map((result) => <tr key={result.id}>
                                                <td>{result.id}</td><td>{result.stage}</td><td>{result.title}</td><td>{result.required ? "Ya" : "Tidak"}</td>
                                                <td><span className="master-qa-status" data-status={result.status}>{result.status}</span></td>
                                                <td>{result.error ? <><strong>{result.error}</strong><pre>{JSON.stringify(result.evidence, null, 2)}</pre></> : <pre>{JSON.stringify(result.evidence ?? {}, null, 2)}</pre>}</td>
                                                <td>{result.deferredUntil ? <span>Menunggu {result.deferredUntil}</span> : <button type="button" disabled={qaRunning || qaApproving || loading || saving} onClick={() => void runQA(result.id)}>Run ulang</button>}</td>
                                            </tr>)}</tbody>
                                        </table>
                                    </div>
                                    {qaRuns.length > 0 && <details className="master-qa-history"><summary>Riwayat {qaRuns.length} run tersimpan</summary>{[...qaRuns].reverse().map((run) => <details key={run.id} className="master-qa-history-run"><summary>{run.finishedAt} · {run.id} · {run.status} · Master {run.masterVersion} · Example {run.exampleVersion}</summary><div className="master-qa-results-wrap"><table className="master-qa-results"><thead><tr><th>ID</th><th>Status</th><th>Bukti / Error</th></tr></thead><tbody>{run.results.map((result) => <tr key={result.id}><td>{result.id}</td><td><span className="master-qa-status" data-status={result.status}>{result.status}</span></td><td>{result.error && <strong>{result.error}</strong>}<pre>{JSON.stringify(result.evidence, null, 2)}</pre></td></tr>)}</tbody></table></div>{run.evidenceScreenshot && <img className="master-qa-history-screenshot" src={run.evidenceScreenshot} alt={`QA failure evidence ${run.id}`} />}</details>)}</details>}
                                </>
                            ) : <p className="master-qa-empty">Test A–I memeriksa elemen Template Master. Test J–L tetap BLOCKED sampai Editor, Dashboard, dan integrasi tahap lanjut disetujui.</p>}
                        </section>
                    )}

                    <div className="master-admin-status" aria-live="polite">
                        {loading ? "Memuat konfigurasi tersimpan..." : message}
                    </div>
                </section>
            </div>
            <style jsx>{`
                .master-admin{min-height:100vh;background:#f3f5f2;color:#202923;padding:32px 22px 64px;font-family:Arial,Helvetica,sans-serif}
                .master-admin-inner{max-width:1320px;margin:0 auto}
                .master-admin-back{color:#49614f;text-decoration:none;font-size:13px}
                .master-admin-header{display:flex;align-items:end;justify-content:space-between;gap:28px;margin:22px 0 28px;padding-bottom:22px;border-bottom:1px solid #d5ddd4}
                .master-admin-eyebrow{margin:0 0 8px;color:#637968;font-size:11px;font-weight:700;letter-spacing:.12em}
                .master-admin-header h1{margin:0;font-size:30px;line-height:1.15}
                .master-admin-header>p{max-width:480px;margin:0;color:#58665c;font-size:13px;line-height:1.6}
                .master-admin-template-list{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:16px}
                .master-admin-template-list button,.master-admin-actions button,.master-admin-actions a{min-width:0;border:1px solid #c8d2c8;border-radius:4px;background:#fff;color:#2c3930;padding:11px 12px;font:inherit;font-size:12px;text-align:left;text-decoration:none;cursor:pointer}
                .master-admin-template-list button.is-selected{border-color:#315c42;background:#e6eee6;color:#21412e;font-weight:700}
                .master-admin-editor{border:1px solid #d2dbd2;background:#fff}
                .master-admin-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border-bottom:1px solid #dfe5df}
                .master-admin-tabs,.master-admin-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
                .master-admin-tabs button{border:0;border-radius:4px;padding:10px 12px;background:transparent;color:#526256;font:inherit;font-size:12px;cursor:pointer}
                .master-admin-tabs button.is-active{background:#e8eee8;color:#23432f;font-weight:700}
                .master-admin-actions button,.master-admin-actions a{padding:9px 12px;text-align:center}
                .master-admin-actions .is-save{border-color:#28563b;background:#28563b;color:#fff;font-weight:700}
                .master-admin-actions button:disabled{opacity:.55;cursor:wait}
                .master-admin-json-field{display:grid;gap:8px;padding:16px;color:#3d4c40;font-size:12px}
                .master-admin-json-field textarea{width:100%;min-height:62vh;box-sizing:border-box;resize:vertical;border:1px solid #d0d8d0;border-radius:4px;padding:14px;background:#f7f9f6;color:#26332a;font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;tab-size:2}
                .master-admin-status{min-height:20px;padding:0 16px 14px;color:#49614f;font-size:12px}
                .master-qa{padding:16px;display:grid;gap:14px}
                .master-qa-header{display:flex;align-items:center;justify-content:space-between;gap:14px}
                .master-qa-header>div:first-child{display:grid;gap:5px}.master-qa-header small{color:#637066;font-size:11px}
                .master-qa-approved{color:#24623a!important;font-weight:700}
                .master-qa-actions{display:flex;gap:7px;flex-wrap:wrap}.master-qa-actions button{border:1px solid #c8d2c8;border-radius:4px;padding:9px 12px;background:#fff;color:#2c3930;font:inherit;font-size:12px;cursor:pointer}.master-qa-actions button.is-save{background:#28563b;color:#fff}.master-qa-actions button:disabled{opacity:.5;cursor:not-allowed}
                .master-qa-gate,.master-qa-message,.master-qa-empty{margin:0;color:#58665c;font-size:12px;line-height:1.55}.master-qa-message{color:#315c42;font-weight:700}
                .master-qa-summary{display:flex;gap:7px;flex-wrap:wrap}.master-qa-summary span,.master-qa-status{padding:5px 8px;border-radius:3px;background:#e9eee9;color:#46554a;font-size:10px;font-weight:700}.master-qa-summary [data-status="PASS"],.master-qa-status[data-status="PASS"]{background:#dff1e3;color:#216b34}.master-qa-summary [data-status="FAIL"],.master-qa-status[data-status="FAIL"]{background:#ffe5e1;color:#a42d23}.master-qa-summary [data-status="BLOCKED"],.master-qa-status[data-status="BLOCKED"]{background:#fff0d6;color:#80520a}.master-qa-summary [data-status="N/A"],.master-qa-status[data-status="N/A"]{background:#e8eaf0;color:#555d6c}
                .master-qa-results-wrap{overflow:auto;max-height:58vh;border:1px solid #dfe5df}.master-qa-results{width:100%;border-collapse:collapse;font-size:11px}.master-qa-results th{position:sticky;top:0;background:#eff3ef;text-align:left}.master-qa-results th,.master-qa-results td{padding:9px;border-bottom:1px solid #e5e9e5;vertical-align:top}.master-qa-results td:first-child{white-space:nowrap;font-weight:700}.master-qa-results pre{max-width:380px;max-height:160px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0;color:#4e5e51;font-size:10px}
                .master-qa-screenshot img{display:block;width:min(100%,900px);height:auto;margin-top:8px;border:1px solid #d2dbd2}.master-qa-history p{font-size:11px;color:#58665c}
                @media(max-width:850px){.master-admin-template-list{grid-template-columns:repeat(2,minmax(0,1fr))}.master-admin-header{align-items:flex-start;flex-direction:column}}
                @media(max-width:560px){.master-admin{padding:22px 12px 40px}.master-admin-template-list{display:flex;overflow-x:auto;padding-bottom:4px}.master-admin-template-list button{flex:0 0 205px}.master-admin-toolbar{align-items:stretch;flex-direction:column}.master-admin-actions{display:grid;grid-template-columns:1fr 1fr}.master-admin-actions .is-save{grid-column:1/-1}.master-admin-json-field textarea{min-height:64vh}.master-qa-header{align-items:flex-start;flex-direction:column}.master-qa-actions{display:grid;width:100%;grid-template-columns:1fr}.master-qa-results{min-width:860px}.master-qa-results-wrap{max-height:60vh}}
            `}</style>
        </main>
    )
}
