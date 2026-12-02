export default function TermsPage() {
  return (
    <div className="card" style={{ maxWidth: 820, margin: "0 auto", lineHeight: 1.7 }}>
      <span className="pill pill-blue" style={{ marginBottom: 10 }}>Legal</span>
      <h1 style={{ margin: "0 0 12px" }}>Terms of Service</h1>
      <p style={{ color: "#475569" }}>
        By accessing MyDistrict, you agree to provide accurate contact and address information for service bookings and to use the platform solely for lawful home and district services.
      </p>
      <h3>Bookings & Completion OTP</h3>
      <p style={{ color: "#475569" }}>
        Customers may cancel bookings while in REQUESTED or CONFIRMED status. A booking is marked COMPLETED only after the customer provides their 6-digit completion OTP to the provider.
      </p>
      <h3>Provider Conduct</h3>
      <p style={{ color: "#475569" }}>
        Service providers must maintain valid KYC documentation and honor quoted service prices. Accounts violating platform standards may be suspended by administrators.
      </p>
    </div>
  );
}
