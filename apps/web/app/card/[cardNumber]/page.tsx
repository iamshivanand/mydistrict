import type { Metadata } from "next";
import PublicSkillCardClient from "./PublicSkillCardClient";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ cardNumber: string }>;
}): Promise<Metadata> {
  const { cardNumber } = await params;
  let title = `Verified Skill Card ${cardNumber.toUpperCase()} | MyDistrict`;
  let description = "View verified local credentials, ratings, and book directly on MyDistrict.";

  try {
    const res = await fetch(`${API_BASE}/providers/card/${encodeURIComponent(cardNumber)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        provider?: {
          displayName?: string;
          skillHeadline?: string | null;
          avgRating?: number;
          totalReviews?: number;
          district?: { name?: string };
        };
      };
      const p = data.provider;
      if (p?.displayName) {
        const district = p.district?.name ?? "MyDistrict";
        title = `${p.displayName} — Verified Skill Card (${district}) | MyDistrict`;
        description = `${p.skillHeadline ?? "Verified Local Service Provider"} • ★ ${(p.avgRating ?? 0).toFixed(1)} (${p.totalReviews ?? 0} reviews). Book verified local pros on MyDistrict.`;
      }
    }
  } catch {
    // Fallback metadata when API is unreachable
  }

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicSkillCardPage({
  params,
}: {
  params: Promise<{ cardNumber: string }>;
}) {
  const { cardNumber } = await params;
  return <PublicSkillCardClient cardNumber={cardNumber} />;
}
