import type { MetadataRoute } from "next";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mydistrict.in";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/providers`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/care-pass`, changeFrequency: "weekly", priority: 0.8 },
  ];

  try {
    const [dRes, cRes] = await Promise.all([
      fetch(`${API_BASE}/catalog/districts`, { next: { revalidate: 3600 } }),
      fetch(`${API_BASE}/catalog/categories?page=1&limit=60`, { next: { revalidate: 3600 } }),
    ]);
    const dJson = (await dRes.json()) as { districts?: Array<{ slug: string }> };
    const cJson = (await cRes.json()) as { categories?: Array<{ slug: string }> };
    for (const d of dJson.districts ?? []) {
      for (const c of cJson.categories ?? []) {
        entries.push({
          url: `${SITE_URL}/${d.slug}/${c.slug}`,
          changeFrequency: "weekly",
          priority: 0.7,
        });
      }
    }
  } catch {
    // fallback to core URLs if API unavailable at build
  }

  return entries;
}
