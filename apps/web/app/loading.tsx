import { SkeletonCards } from "./components/SkeletonCards";

export default function Loading() {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="skeleton" style={{ height: 120, borderRadius: 16 }} />
      <SkeletonCards count={4} />
    </div>
  );
}
