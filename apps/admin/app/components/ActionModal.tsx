"use client";
import { useState } from "react";

export function ActionModal({
  open,
  title,
  placeholder = "Reason / note (optional)",
  confirmLabel = "Confirm",
  danger = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h3 style={{ margin: 0, fontSize: 16 }}>{title}</h3>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={placeholder}
          autoFocus
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setReason("");
              onClose();
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`btn btn-sm ${danger ? "btn-danger" : "btn-primary"}`}
            onClick={() => {
              const val = reason.trim();
              setReason("");
              onConfirm(val);
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
