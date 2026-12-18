"use client";
import { useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { MaskedCallModal } from "../../components/MaskedCallModal";

export default function CallPage() {
  const params = useParams<{ bookingId: string }>();
  const search = useSearchParams();
  const tok = search.get("token");

  useEffect(() => {
    if (tok && typeof window !== "undefined") {
      localStorage.setItem("md_token", tok);
    }
  }, [tok]);

  return (
    <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <MaskedCallModal
        bookingId={params.bookingId}
        peerLabel="Verified Partner"
        onClose={() => {
          if (typeof window !== "undefined") window.history.back();
        }}
      />
    </div>
  );
}
