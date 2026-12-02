export default function PrivacyPage() {
  return (
    <div className="card" style={{ maxWidth: 820, margin: "0 auto", lineHeight: 1.7 }}>
      <span className="pill pill-blue" style={{ marginBottom: 10 }}>Legal</span>
      <h1 style={{ margin: "0 0 12px" }}>Privacy Policy</h1>
      <p style={{ color: "#475569" }}>
        MyDistrict collects only the information required to connect customers with verified local service providers: your mobile number for OTP authentication, booking address details shared only with your assigned provider, and KYC documents submitted by providers for admin verification.
      </p>
      <h3>KYC & Location Privacy</h3>
      <p style={{ color: "#475569" }}>
        Provider identity numbers, bank/UPI details, and verification documents are restricted to authorized platform administrators and are never returned on public provider endpoints. Exact coordinates are only shown when a provider explicitly opts in.
      </p>
      <h3>Data Security</h3>
      <p style={{ color: "#475569" }}>
        Authentication uses short-lived JWT access tokens and rotated refresh tokens. You can sign out at any time from your Account page.
      </p>
    </div>
  );
}
