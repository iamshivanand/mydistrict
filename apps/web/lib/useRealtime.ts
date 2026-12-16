"use client";
import { useEffect, useRef } from "react";
import { getStoredToken } from "./api";

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export type RealtimeHandler = (eventType: string, data: unknown) => void;

export function useRealtime(onEvent: RealtimeHandler, enabled = true) {
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const token = getStoredToken();
    if (!token) return;

    const url = `${baseUrl}/realtime/stream?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);

    const handle = (type: string) => (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as { data?: unknown };
        cbRef.current(type, parsed.data ?? parsed);
      } catch {
        cbRef.current(type, ev.data);
      }
    };

    const events = ["booking_update", "chat_message", "location_update", "notification", "job_bid"];
    const listeners = events.map((evName) => {
      const fn = handle(evName);
      es.addEventListener(evName, fn as EventListener);
      return { evName, fn };
    });

    return () => {
      for (const { evName, fn } of listeners) {
        es.removeEventListener(evName, fn as EventListener);
      }
      es.close();
    };
  }, [enabled]);
}
