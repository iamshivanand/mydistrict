"use client";
import { useMemo } from "react";
import { toQR } from "toqr";

export function QrCodeSvg({ value, size = 140 }: { value: string; size?: number }) {
  const { modules, dim } = useMemo(() => {
    const arr = toQR(value || "MD");
    const d = Math.round(Math.sqrt(arr.length));
    return { modules: arr, dim: d };
  }, [value]);

  if (!dim) return null;

  const rects: string[] = [];
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      if (modules[y * dim + x]) {
        rects.push(`M${x},${y}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${dim + 4} ${dim + 4}`}
      role="img"
      aria-label={`QR Code for ${value}`}
      style={{ background: "#ffffff", borderRadius: 8, border: "1px solid #e2e8f0", display: "block" }}
    >
      <rect x={-2} y={-2} width={dim + 4} height={dim + 4} fill="#ffffff" />
      <path d={rects.join("")} fill="#0f172a" />
    </svg>
  );
}
