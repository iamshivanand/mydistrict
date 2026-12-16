"use client";
import { useEffect, useState } from "react";

export function PhotoCaptureModule({
  prompt,
  files,
  onChange,
  accent = "#2563eb",
}: {
  prompt: string;
  files: File[];
  onChange: (next: File[]) => void;
  accent?: string;
}) {
  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [files]);

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#ffffff", border: "1px dashed #cbd5e1", display: "grid", gap: 8 }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>📷 {prompt}</div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label
          style={{
            padding: "6px 12px",
            borderRadius: 8,
            border: `1px solid ${accent}`,
            color: accent,
            fontSize: 12.5,
            fontWeight: 700,
            cursor: "pointer",
            background: "#fff",
          }}
        >
          + Attach Photos ({files.length}/4)
          <input
            type="file"
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              onChange([...files, ...picked].slice(0, 4));
            }}
          />
        </label>
        {files.length > 0 && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onChange([])}
          >
            Clear
          </button>
        )}
      </div>
      {previews.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {previews.map((src, i) => (
            <div key={i} style={{ position: "relative" }}>
              <img
                src={src}
                alt={`Issue photo ${i + 1}`}
                style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid #cbd5e1" }}
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => onChange(files.filter((_, idx) => idx !== i))}
                style={{
                  position: "absolute",
                  top: -6,
                  right: -6,
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  border: "none",
                  background: "#ef4444",
                  color: "#fff",
                  fontSize: 10,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
