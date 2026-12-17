"use client";
import { useState } from "react";
import { getStoredLang } from "../../lib/i18n";

export function VoiceSearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Search or speak (e.g. AC, plumber, safai)...",
}: {
  value: string;
  onChange: (val: string) => void;
  onSubmit?: (val: string) => void;
  placeholder?: string;
}) {
  const [listening, setListening] = useState(false);
  const [voiceErr, setVoiceErr] = useState("");

  function startVoice() {
    if (typeof window === "undefined") return;
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceErr("Voice search requires Chrome, Edge, or Safari.");
      return;
    }
    setVoiceErr("");
    const rec = new SR();
    rec.lang = getStoredLang() === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript?.trim() ?? "";
      if (text) {
        onChange(text);
        onSubmit?.(text);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceErr("Could not hear clearly. Try again.");
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <div style={{ display: "grid", gap: 4, flex: 1 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={listening ? "Listening… speak now" : placeholder}
          style={{ flex: 1, border: "none", background: "transparent", boxShadow: "none" }}
        />
        <button
          type="button"
          className={`btn btn-sm ${listening ? "" : "btn-outline"}`}
          onClick={startVoice}
          title="Search with Voice (Hindi / English)"
          aria-label="Search with Voice"
          style={
            listening
              ? { background: "#dc2626", color: "#fff", borderRadius: 999 }
              : { borderRadius: 999, borderColor: "var(--primary)", color: "var(--primary-dark)" }
          }
        >
          {listening ? "🎙️ Listening…" : "🎙️ Speak"}
        </button>
      </div>
      {voiceErr && <span style={{ fontSize: 11.5, color: "#dc2626", paddingLeft: 10 }}>{voiceErr}</span>}
    </div>
  );
}
