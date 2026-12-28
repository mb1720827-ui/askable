"use client";

import { useState } from "react";

export function Copy({ label, text, main }: { label: string; text?: string; main?: boolean }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text ?? location.href);
      setMessage("Copied.");
    } catch {
      setMessage(text === undefined ? "Could not copy. Copy the address from your browser instead." : "Could not copy. Select the text and copy it.");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={main ? "btn-main" : "btn"} onClick={copy}>
        {label}
      </button>
      <span role="status" className="text-good">
        {message}
      </span>
    </div>
  );
}
