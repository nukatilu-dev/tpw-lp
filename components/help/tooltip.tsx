"use client"

import { useState } from "react"

/** Inline help tooltip (Master Spec E1). */
export default function HelpTip({ text, label = "Bantuan" }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false)

  return (
    <span
      className="help-tip-wrap"
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((current) => !current)}
      >
        ?
      </button>
      {open && <span role="tooltip" className="help-tip-bubble">{text}</span>}
    </span>
  )
}
