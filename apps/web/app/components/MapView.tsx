"use client";
import { useEffect, useRef } from "react";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  href?: string;
}

interface LeafletLike {
  map: (el: HTMLElement, opts?: Record<string, unknown>) => {
    setView: (c: [number, number], z: number) => void;
    fitBounds: (b: unknown, opts?: Record<string, unknown>) => void;
    on: (ev: string, cb: (e: { latlng: { lat: number; lng: number } }) => void) => void;
    remove: () => void;
  };
  tileLayer: (url: string, opts?: Record<string, unknown>) => { addTo: (m: unknown) => void };
  circleMarker: (c: [number, number], opts?: Record<string, unknown>) => {
    addTo: (m: unknown) => { bindPopup: (html: string) => void; setLatLng: (c: [number, number]) => void };
  };
  latLngBounds: (pts: [number, number][]) => unknown;
}

function loadLeaflet(): Promise<LeafletLike> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { L?: LeafletLike };
    if (w.L) {
      resolve(w.L);
      return;
    }
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    const existing = document.getElementById("leaflet-js") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => (w.L ? resolve(w.L) : reject(new Error("Leaflet failed"))));
      return;
    }
    const script = document.createElement("script");
    script.id = "leaflet-js";
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = () => (w.L ? resolve(w.L) : reject(new Error("Leaflet failed")));
    script.onerror = () => reject(new Error("Failed to load map library"));
    document.body.appendChild(script);
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
}

export function MapView({
  markers,
  center = [28.367, 79.4304],
  zoom = 12,
  height = 300,
  onPickLocation,
}: {
  markers: MapMarker[];
  center?: [number, number];
  zoom?: number;
  height?: number;
  onPickLocation?: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let disposed = false;
    let mapInstance: ReturnType<LeafletLike["map"]> | null = null;

    loadLeaflet()
      .then((L) => {
        if (disposed || !containerRef.current) return;
        const first = markers[0];
        const initCenter: [number, number] = first ? [first.lat, first.lng] : center;
        mapInstance = L.map(containerRef.current, { scrollWheelZoom: false });
        mapInstance.setView(initCenter, zoom);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }).addTo(mapInstance);

        markers.forEach((m) => {
          const popup = [
            `<strong>${escapeHtml(m.title)}</strong>`,
            m.subtitle ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(m.subtitle)}</div>` : "",
            m.href ? `<div style="margin-top:6px;"><a href="${escapeHtml(m.href)}" style="color:#2563eb;font-weight:700;">View & Book →</a></div>` : "",
          ].join("");
          L.circleMarker([m.lat, m.lng], {
            radius: 9,
            fillColor: "#2563eb",
            color: "#ffffff",
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9,
          })
            .addTo(mapInstance)
            .bindPopup(popup);
        });

        if (markers.length > 1) {
          const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng]));
          mapInstance.fitBounds(bounds, { padding: [30, 30] });
        }

        if (onPickLocation) {
          let pickPin: { setLatLng: (c: [number, number]) => void } | null = null;
          mapInstance.on("click", (e) => {
            const lat = Number(e.latlng.lat.toFixed(6));
            const lng = Number(e.latlng.lng.toFixed(6));
            if (pickPin) {
              pickPin.setLatLng([lat, lng]);
            } else if (mapInstance) {
              pickPin = L.circleMarker([lat, lng], {
                radius: 9,
                fillColor: "#16a34a",
                color: "#ffffff",
                weight: 2,
                opacity: 1,
                fillOpacity: 0.95,
              }).addTo(mapInstance);
            }
            onPickLocation(lat, lng);
          });
        }
      })
      .catch(() => {});

    return () => {
      disposed = true;
      mapInstance?.remove();
    };
  }, [markers, center, zoom]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height,
        borderRadius: 12,
        overflow: "hidden",
        border: "1px solid #cbd5e1",
        background: "#f1f5f9",
      }}
    />
  );
}
