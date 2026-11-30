"use client"

import { useState } from "react"
import { CONTEXT_HELP, GENERAL_HELP, findTopic } from "@/lib/help/content"

/**
 * Floating help launcher with context help, general help, and tutorials
 * (Master Spec E2, E3, E4).
 */
export default function HelpFab({ context }: { context?: string }) {
  const [open, setOpen] = useState(false)
  const [activeTopic, setActiveTopic] = useState<string | null>(null)
  const ctx = context ? CONTEXT_HELP[context] : undefined

  return (
    <div className="help-system">
      {open && (
        <div className="help-panel" role="dialog" aria-label="Pusat bantuan TPW-LP">
          <div className="help-panel-head">
            <strong>Pusat Bantuan TPW-LP</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="Tutup bantuan">×</button>
          </div>

          {ctx && (
            <div className="help-context">
              <span className="help-context-tag">BANTUAN HALAMAN INI</span>
              <strong>{ctx.title}</strong>
              <p>{ctx.body}</p>
            </div>
          )}

          <div className="help-topics">
            {GENERAL_HELP.map((topic) => {
              const isOpen = activeTopic === topic.id
              return (
                <div key={topic.id} className="help-topic">
                  <button
                    type="button"
                    onClick={() => setActiveTopic(isOpen ? null : topic.id)}
                    aria-expanded={isOpen}
                  >
                    <span>{topic.title}</span>
                    <small>{topic.summary}</small>
                  </button>
                  {isOpen && (
                    <ol>
                      {topic.steps.map((step, index) => (
                        <li key={index}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              )
            })}
          </div>

          {ctx && (
            <p className="help-related">
              Terkait:{" "}
              {ctx.topics
                .map((id) => findTopic(id)?.title)
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        className="help-fab"
        aria-label="Buka bantuan"
        onClick={() => setOpen((current) => !current)}
      >
        ?
      </button>
    </div>
  )
}
