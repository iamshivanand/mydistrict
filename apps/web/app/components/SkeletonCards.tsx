export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card" style={{ display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div className="skeleton" style={{ width: 42, height: 42, borderRadius: 12 }} />
            <div style={{ flex: 1, display: "grid", gap: 6 }}>
              <div className="skeleton" style={{ height: 16, width: "60%" }} />
              <div className="skeleton" style={{ height: 12, width: "40%" }} />
            </div>
          </div>
          <div className="skeleton" style={{ height: 12, width: "90%" }} />
          <div className="skeleton" style={{ height: 12, width: "70%" }} />
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <div className="skeleton" style={{ height: 24, width: 80, borderRadius: 999 }} />
            <div className="skeleton" style={{ height: 24, width: 96, borderRadius: 999 }} />
          </div>
        </div>
      ))}
    </div>
  );
}
