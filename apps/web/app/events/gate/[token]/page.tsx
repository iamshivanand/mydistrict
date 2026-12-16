"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../../lib/api";

interface GateInfo {
  gate: { label: string; expiresAt: string; scansCount: number; requiresPin: boolean };
  event: { id: string; title: string; venueName: string; startsAt: string };
  stats: { totalTickets: number; checkedInCount: number };
}

interface CheckinResult {
  ok?: boolean;
  admittedNow?: number;
  error?: string;
  ticket?: {
    passCode: string;
    quantity: number;
    checkedInCount: number;
    remaining: number;
    tierName: string;
    holderName: string;
    paymentStatus?: string;
    checkedInAt: string;
  };
}

export default function EventGateScannerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [info, setInfo] = useState<GateInfo | null>(null);
  const [err, setErr] = useState("");
  const [passCode, setPassCode] = useState("");
  const [pin, setPin] = useState("");
  const [admitCount, setAdmitCount] = useState(1);
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const loadInfo = useCallback(async () => {
    try {
      const d = await api().get<GateInfo>(`/events/gate/${encodeURIComponent(token)}`);
      setInfo(d);
      setErr("");
    } catch (e) {
      setErr((e as Error).message || "Invalid or expired gate pass.");
    }
  }, [token]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const confirmCode = useCallback(
    async (codeToVerify: string) => {
      const clean = codeToVerify.trim().toUpperCase();
      if (!clean) return;
      setBusy(true);
      setResult(null);
      try {
        const res = await api().post<CheckinResult>(`/events/gate/${encodeURIComponent(token)}/checkin`, {
          passCode: clean,
          admitCount,
          ...(pin.trim() ? { pin: pin.trim() } : {}),
        });
        setResult({ ok: true, admittedNow: res.admittedNow, ticket: res.ticket });
        setPassCode("");
        await loadInfo();
      } catch (e) {
        setResult({ ok: false, error: (e as Error).message || "Check-in failed" });
      } finally {
        setBusy(false);
      }
    },
    [token, pin, admitCount, loadInfo]
  );

  useEffect(() => {
    if (!cameraOn) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;

    async function startCam() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (videoRef.current && !stopped) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        if (Detector) {
          const detector = new Detector({ formats: ["qr_code"] });
          timer = setInterval(async () => {
            if (!videoRef.current || stopped) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes[0]?.rawValue) {
                setCameraOn(false);
                setPassCode(codes[0].rawValue);
                void confirmCode(codes[0].rawValue);
              }
            } catch {
              // ignore frame errors
            }
          }, 500);
        }
      } catch {
        setCameraOn(false);
        setResult({ ok: false, error: "Camera unavailable — enter Pass Code manually below." });
      }
    }

    void startCam();
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn, confirmCode]);

  if (err) {
    return (
      <div className="card" style={{ maxWidth: 520, margin: "40px auto", textAlign: "center" }}>
        <h2 style={{ color: "#dc2626", marginTop: 0 }}>Gate Access Unavailable</h2>
        <p style={{ color: "#475569" }}>{err}</p>
        <p style={{ fontSize: 12.5, color: "#64748b" }}>Ask the event organizer to issue a new temporary Gate Pass link.</p>
      </div>
    );
  }

  if (!info) {
    return <div className="card" style={{ maxWidth: 520, margin: "40px auto" }}>Loading Gate Scanner…</div>;
  }

  return (
    <div style={{ maxWidth: 560, margin: "20px auto", display: "grid", gap: 16 }}>
      <div className="card" style={{ background: "linear-gradient(135deg, #0f172a, #1e3a8a)", color: "#fff" }}>
        <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: "#93c5fd", fontWeight: 700 }}>
          Temporary Gate Entry Scanner • Limited Access
        </div>
        <h1 style={{ margin: "6px 0 4px", fontSize: 22 }}>{info.event.title}</h1>
        <div style={{ fontSize: 13.5, color: "#cbd5e1" }}>
          📍 {info.event.venueName} • 🛡️ {info.gate.label}
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 12, fontSize: 13 }}>
          <span>✅ Checked In: <strong>{info.stats.checkedInCount} / {info.stats.totalTickets}</strong></span>
          <span>⏱️ Expires: <strong>{new Date(info.gate.expiresAt).toLocaleString()}</strong></span>
        </div>
      </div>

      <div className="card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <strong>Scan or Enter Ticket Pass Code</strong>
          <button
            type="button"
            className={`btn btn-sm ${cameraOn ? "btn-outline" : ""}`}
            onClick={() => setCameraOn((v) => !v)}
          >
            {cameraOn ? "Stop Camera" : "📷 Scan QR with Camera"}
          </button>
        </div>

        {cameraOn && (
          <video
            ref={videoRef}
            playsInline
            muted
            style={{ width: "100%", maxHeight: 280, borderRadius: 10, background: "#000", objectFit: "cover" }}
          />
        )}

        {info.gate.requiresPin && (
          <input
            className="input"
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Gate PIN (required by organizer)"
          />
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void confirmCode(passCode);
          }}
          style={{ display: "flex", gap: 8 }}
        >
          <input
            className="input"
            value={passCode}
            onChange={(e) => setPassCode(e.target.value)}
            placeholder="e.g. MD-EVT-A1B2C3D4"
            style={{ fontFamily: "monospace", textTransform: "uppercase", flex: 1 }}
            required
          />
          <select
            className="input"
            style={{ width: 100 }}
            value={admitCount}
            onChange={(e) => setAdmitCount(Number(e.target.value))}
            title="People entering now"
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>Admit {n}</option>
            ))}
          </select>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Checking…" : "Confirm Entry"}
          </button>
        </form>

        {result && (
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              border: `1px solid ${result.ok ? "#22c55e" : "#ef4444"}`,
              background: result.ok ? "#f0fdf4" : "#fef2f2",
            }}
          >
            {result.ok && result.ticket ? (
              <div style={{ display: "grid", gap: 4 }}>
                <div style={{ fontWeight: 800, color: "#15803d", fontSize: 16 }}>
                  ✅ ENTRY CONFIRMED (+{result.admittedNow ?? 1} admitted)
                </div>
                <div>
                  <strong>{result.ticket.holderName}</strong> • {result.ticket.checkedInCount} / {result.ticket.quantity} admitted ({result.ticket.tierName})
                </div>
                <div style={{ fontSize: 12.5, color: "#475569", fontFamily: "monospace" }}>
                  Pass: {result.ticket.passCode} • {result.ticket.remaining} remaining • {result.ticket.paymentStatus}
                </div>
              </div>
            ) : (
              <div style={{ fontWeight: 700, color: "#dc2626" }}>❌ {result.error}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
