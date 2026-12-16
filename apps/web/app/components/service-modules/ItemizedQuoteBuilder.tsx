"use client";
import { useState } from "react";
import type { PartsRateItem } from "@mydistrict/shared-types";
import { api } from "../../../lib/api";

export interface QuoteLineItem {
  label: string;
  qty: number;
  unitPrice: number;
}

export function ItemizedQuoteBuilder({
  bookingId,
  partsPresets = [],
  baseQuoted,
  onSubmitted,
}: {
  bookingId: string;
  partsPresets?: PartsRateItem[];
  baseQuoted: number;
  onSubmitted: () => void;
}) {
  const [items, setItems] = useState<QuoteLineItem[]>([
    { label: "Service & Labor Charge", qty: 1, unitPrice: baseQuoted },
  ]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const total = items.reduce((s, it) => s + Math.max(1, it.qty) * Math.max(0, it.unitPrice), 0);

  function addPreset(p: PartsRateItem) {
    const mid = Math.round((p.minPrice + p.maxPrice) / 2);
    setItems((prev) => [...prev, { label: p.name, qty: 1, unitPrice: mid }]);
  }

  async function submit() {
    const valid = items.filter((it) => it.label.trim());
    if (valid.length === 0) return;
    setBusy(true);
    setErr("");
    try {
      await api().post(`/bookings/${bookingId}/quote`, {
        items: valid,
        note: note.trim() || undefined,
      });
      onSubmitted();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid #cbd5e1", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ fontSize: 13 }}>🧾 Itemized Quote Builder (Parts + Labor)</strong>
        <strong style={{ color: "#2563eb" }}>Total: ₹{total}</strong>
      </div>

      {partsPresets.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11.5, color: "#64748b", alignSelf: "center" }}>Quick Add:</span>
          {partsPresets.map((p) => (
            <button
              key={p.name}
              type="button"
              className="btn btn-outline btn-sm"
              style={{ fontSize: 11, padding: "2px 8px" }}
              onClick={() => addPreset(p)}
            >
              + {p.name}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gap: 6 }}>
        {items.map((it, idx) => (
          <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 64px 90px auto", gap: 6, alignItems: "center" }}>
            <input
              className="input"
              placeholder="Item / Part / Labor"
              value={it.label}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], label: e.target.value };
                setItems(next);
              }}
            />
            <input
              className="input"
              type="number"
              min={1}
              value={it.qty}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], qty: Math.max(1, Number(e.target.value) || 1) };
                setItems(next);
              }}
            />
            <input
              className="input"
              type="number"
              min={0}
              placeholder="₹"
              value={it.unitPrice}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], unitPrice: Math.max(0, Number(e.target.value) || 0) };
                setItems(next);
              }}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => items.length > 1 && setItems(items.filter((_, i) => i !== idx))}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setItems([...items, { label: "", qty: 1, unitPrice: 0 }])}
        >
          + Add Line Item
        </button>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder="Note for customer (e.g. Old capacitor burnt)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void submit()}>
          {busy ? "Sending…" : `Send ₹${total} Quote`}
        </button>
      </div>
      {err && <div style={{ fontSize: 12, color: "#dc2626" }}>{err}</div>}
    </div>
  );
}
