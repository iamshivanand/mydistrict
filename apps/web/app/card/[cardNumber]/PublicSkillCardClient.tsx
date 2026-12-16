"use client";
import { useEffect, useState } from "react";
import { api } from "../../../lib/api";
import { SkillCard, type SkillCardData } from "../../components/SkillCard";

export default function PublicSkillCardClient({ cardNumber }: { cardNumber: string }) {
  const [provider, setProvider] = useState<SkillCardData | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api()
      .get<{ provider: SkillCardData }>(`/providers/card/${encodeURIComponent(cardNumber)}`)
      .then((res) => {
        setProvider(res.provider);
        api()
          .post(`/providers/card/${encodeURIComponent(cardNumber)}/track`, { event: "view" })
          .catch(() => {});
      })
      .catch((e) => setErr((e as Error).message || "Skill Card not found"));
  }, [cardNumber]);

  if (err) {
    return (
      <div className="card" style={{ maxWidth: 600, margin: "32px auto", textAlign: "center" }}>
        <h2>Skill Card Not Found</h2>
        <p style={{ color: "#64748b" }}>{err}</p>
        <a href="/providers" className="btn">Browse Verified Providers</a>
      </div>
    );
  }

  if (!provider) {
    return <div className="card" style={{ maxWidth: 680, margin: "32px auto" }}>Loading Verified Skill Card…</div>;
  }

  return (
    <div style={{ maxWidth: 720, margin: "20px auto", display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <a href={`/providers/${provider.id}`} style={{ color: "#2563eb", fontWeight: 600, fontSize: 14 }}>
          ← Full Provider Profile &amp; Reviews
        </a>
        <a href={`/providers/${provider.id}`} className="btn btn-sm">
          Book This Provider →
        </a>
      </div>

      <SkillCard provider={provider} showShare />
    </div>
  );
}
