"use client";
import { useState } from "react";
import type { SopReadingField } from "@mydistrict/shared-types";
import { api, API_FILES } from "../../../lib/api";

export function CompletionProofCard({
  mode,
  bookingId,
  sopReadings = [],
  existingPhotos = [],
  existingProof = null,
  required = false,
  onSaved,
}: {
  mode: "provider" | "consumer";
  bookingId: string;
  sopReadings?: SopReadingField[];
  existingPhotos?: string[];
  existingProof?: Record<string, unknown> | null;
  required?: boolean;
  onSaved?: () => void;
}) {
  const [photos, setPhotos] = useState<File[]>([]);
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function saveProof() {
    setBusy(true);
    setMsg("");
    try {
      const cleanReadings: Record<string, string> = {};
      for (const [k, v] of Object.entries(readings)) {
        if (v.trim()) cleanReadings[k] = v.trim();
      }
      if (photos.length > 0) {
        const fd = new FormData();
        photos.slice(0, 4).forEach((f) => fd.append("photos", f));
        if (Object.keys(cleanReadings).length > 0) {
          fd.append("readings", JSON.stringify(cleanReadings));
        }
        await api().postForm(`/bookings/${bookingId}/completion-proof`, fd);
      } else {
        await api().post(`/bookings/${bookingId}/completion-proof`, { readings: cleanReadings });
      }
      setPhotos([]);
      setMsg("✓ Completion proof saved!");
      onSaved?.();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const proofEntries = existingProof && typeof existingProof === "object"
    ? Object.entries(existingProof).filter(([, v]) => v !== undefined && v !== null && v !== "")
    : [];

  if (mode === "consumer") {
    if (existingPhotos.length === 0 && proofEntries.length === 0) return null;
    return (
      <div style={{ marginTop: 8, padding: 10, borderRadius: 10, background: "#f0fdf4", border: "1px solid #bbf7d0", display: "grid", gap: 6 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: "#166534" }}>✅ Verified Work &amp; SOP Proof</div>
        {proofEntries.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {proofEntries.map(([k, v]) => {
              const matched = sopReadings.find((f) => f.key === k);
              const label = matched?.label || k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
              return (
                <span key={k} className="pill pill-green" style={{ fontSize: 11.5 }}>
                  {label}: <strong>{String(v)}</strong>
                </span>
              );
            })}
          </div>
        )}
        {existingPhotos.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {existingPhotos.map((u, i) => {
              const src = u.startsWith("http") ? u : `${API_FILES}${u}`;
              return (
                <a key={i} href={src} target="_blank" rel="noopener noreferrer">
                  <img src={src} alt={`Completion proof ${i + 1}`} style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid #86efac" }} />
                </a>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#f0fdf4", border: "1px solid #bbf7d0", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <strong style={{ fontSize: 12.5, color: "#166534" }}>
          📸 Work Completion Proof &amp; SOP Readings {required ? "(Required)" : "(Recommended)"}
        </strong>
        {(existingPhotos.length > 0 || proofEntries.length > 0) && (
          <span className="pill pill-green" style={{ fontSize: 11 }}>Saved ✓</span>
        )}
      </div>

      {sopReadings.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
          {sopReadings.map((f) => (
            <div key={f.key}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "#14532d", marginBottom: 2 }}>{f.label}</div>
              <input
                className="input"
                placeholder={f.placeholder}
                value={readings[f.key] ?? (existingProof?.[f.key] ? String(existingProof[f.key]) : "")}
                onChange={(e) => setReadings((m) => ({ ...m, [f.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label className="btn btn-outline btn-sm" style={{ cursor: "pointer" }}>
          📷 After Photos ({photos.length})
          <input
            type="file"
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, 4))}
          />
        </label>
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void saveProof()}>
          {busy ? "Saving…" : "Save Completion Proof"}
        </button>
        {msg && <span style={{ fontSize: 12, color: msg.startsWith("Error") ? "#dc2626" : "#15803d" }}>{msg}</span>}
      </div>
    </div>
  );
}
