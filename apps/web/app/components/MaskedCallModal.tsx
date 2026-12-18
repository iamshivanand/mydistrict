"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";

export function MaskedCallModal({
  bookingId,
  peerLabel,
  incomingOffer,
  onClose,
}: {
  bookingId: string;
  peerLabel: string;
  incomingOffer?: RTCSessionDescriptionInit | null;
  onClose: () => void;
}) {
  const [status, setStatus] = useState(incomingOffer ? "Incoming Masked Call…" : "Connecting safely…");
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState("");
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sessionIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const timer = setInterval(() => {
      setElapsed((s) => s + 1);
    }, 1000);

    async function init() {
      try {
        const pc = new RTCPeerConnection({
          iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
        });
        pcRef.current = pc;

        pc.ontrack = (ev) => {
          if (audioRef.current && ev.streams[0]) {
            audioRef.current.srcObject = ev.streams[0];
          }
        };

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            void api().post(`/bookings/${bookingId}/call/signal`, {
              action: "ice",
              sessionId: sessionIdRef.current,
              payload: ev.candidate,
            }).catch(() => {});
          }
        };

        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!active) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        }

        if (incomingOffer) {
          await pc.setRemoteDescription(new RTCSessionDescription(incomingOffer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          const res = await api().post<{ session?: { id: string } }>(`/bookings/${bookingId}/call/signal`, {
            action: "answer",
            payload: answer,
          });
          sessionIdRef.current = res.session?.id;
          if (active) setStatus("🔒 Connected · Numbers Hidden");
        } else {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          const res = await api().post<{ session?: { id: string } }>(`/bookings/${bookingId}/call/signal`, {
            action: "offer",
            payload: offer,
          });
          sessionIdRef.current = res.session?.id;
          if (active) setStatus("📞 Ringing safely inside MyDistrict…");
        }
      } catch (e) {
        if (active) setErr((e as Error).message || "Could not start masked audio call");
      }
    }

    void init();

    const onSignal = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        bookingId?: string;
        action?: string;
        payload?: unknown;
      }>).detail;
      if (!detail || detail.bookingId !== bookingId) return;
      const pc = pcRef.current;
      if (!pc) return;
      if (detail.action === "answer" && detail.payload) {
        void pc.setRemoteDescription(new RTCSessionDescription(detail.payload as RTCSessionDescriptionInit));
        setStatus("🔒 Connected · Numbers Hidden");
      } else if (detail.action === "ice" && detail.payload) {
        void pc.addIceCandidate(new RTCIceCandidate(detail.payload as RTCIceCandidateInit)).catch(() => {});
      } else if (detail.action === "hangup" || detail.action === "reject") {
        setStatus("Call ended");
        onClose();
      }
    };

    window.addEventListener("md-call-signal", onSignal);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("md-call-signal", onSignal);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
  }, [bookingId, incomingOffer, onClose]);

  async function hangUp() {
    try {
      await api().post(`/bookings/${bookingId}/call/signal`, {
        action: "hangup",
        sessionId: sessionIdRef.current,
      });
    } catch {
      // ignore
    }
    onClose();
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  }

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="home-modal-backdrop" onClick={() => void hangUp()}>
      <div className="home-modal-card" style={{ maxWidth: 400, textAlign: "center", display: "grid", gap: 14 }} onClick={(e) => e.stopPropagation()}>
        <audio ref={audioRef} autoPlay />
        <span className="pill pill-green" style={{ margin: "0 auto" }}>
          🔒 Masked In-App Call · Phone Numbers Hidden
        </span>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{peerLabel}</div>
          <div style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>{status}</div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 6, color: "var(--primary)" }}>
            {mm}:{ss}
          </div>
        </div>
        {err && <div className="alert alert-err">{err}</div>}
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button type="button" className="btn btn-outline" onClick={toggleMute}>
            {muted ? "🔇 Unmute" : "🎙️ Mute"}
          </button>
          <button type="button" className="btn" style={{ background: "#dc2626" }} onClick={() => void hangUp()}>
            📵 Hang Up
          </button>
        </div>
      </div>
    </div>
  );
}
