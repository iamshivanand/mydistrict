"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";

export function VoiceNoteRecorder({
  bookingId,
  maxSeconds = 30,
  onUploaded,
  onError,
}: {
  bookingId: string;
  maxSeconds?: number;
  onUploaded: () => void;
  onError?: (msg: string) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecRef.current && mediaRecRef.current.state === "recording") {
        mediaRecRef.current.stop();
      }
    };
  }, []);

  async function startRecording() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError?.("Microphone recording is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      secRef.current = 0;
      setSeconds(0);

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        if (blob.size < 100) return;
        setUploading(true);
        try {
          const fd = new FormData();
          fd.append("audio", blob, `voice-${Date.now()}.webm`);
          fd.append("durationSec", String(Math.max(1, secRef.current)));
          await api().postForm(`/bookings/${bookingId}/messages/voice`, fd);
          onUploaded();
        } catch (err) {
          onError?.((err as Error).message || "Could not upload voice note");
        } finally {
          setUploading(false);
        }
      };

      mediaRecRef.current = rec;
      rec.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        secRef.current += 1;
        setSeconds(secRef.current);
        if (secRef.current >= maxSeconds) {
          rec.stop();
        }
      }, 1000);
    } catch {
      onError?.("Microphone permission denied.");
    }
  }

  function stopRecording() {
    if (mediaRecRef.current && mediaRecRef.current.state === "recording") {
      mediaRecRef.current.stop();
    }
  }

  return (
    <button
      type="button"
      className={`btn btn-sm ${recording ? "" : "btn-outline"}`}
      disabled={uploading}
      onClick={recording ? stopRecording : startRecording}
      style={recording ? { background: "#dc2626", color: "#fff" } : undefined}
      title="Record a voice note (no phone number needed)"
    >
      {uploading ? "Sending…" : recording ? `⏹ Stop (${seconds}s)` : "🎙️ Voice Note"}
    </button>
  );
}
