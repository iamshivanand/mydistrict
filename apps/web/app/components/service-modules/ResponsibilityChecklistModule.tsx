"use client";

export function ResponsibilityChecklistModule({
  providerBrings,
  customerArranges,
}: {
  providerBrings: string[];
  customerArranges: string[];
}) {
  if (providerBrings.length === 0 && customerArranges.length === 0) return null;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
      <div style={{ padding: 10, borderRadius: 10, background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
        <div style={{ fontWeight: 800, color: "#166534", marginBottom: 4 }}>🧰 Provider Brings</div>
        <ul style={{ margin: 0, paddingLeft: 16, color: "#14532d", display: "grid", gap: 3 }}>
          {providerBrings.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div style={{ padding: 10, borderRadius: 10, background: "#fffbeb", border: "1px solid #fde68a" }}>
        <div style={{ fontWeight: 800, color: "#92400e", marginBottom: 4 }}>🏡 You Arrange</div>
        <ul style={{ margin: 0, paddingLeft: 16, color: "#78350f", display: "grid", gap: 3 }}>
          {customerArranges.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
