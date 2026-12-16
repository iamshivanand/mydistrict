export default function AdminLoading() {
  return (
    <div style={{ padding: 28, display: "grid", gap: 16 }}>
      <div className="skeleton" style={{ height: 48, width: 260 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
        <div className="skeleton" style={{ height: 96 }} />
        <div className="skeleton" style={{ height: 96 }} />
        <div className="skeleton" style={{ height: 96 }} />
        <div className="skeleton" style={{ height: 96 }} />
      </div>
      <div className="skeleton" style={{ height: 220 }} />
    </div>
  );
}
