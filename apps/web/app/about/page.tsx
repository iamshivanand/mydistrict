export default function AboutPage() {
  return (
    <div style={{ display: "grid", gap: 24 }}>
      <section className="hero">
        <span className="pill" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", marginBottom: 12 }}>
          About MyDistrict
        </span>
        <h1>Trusted neighborhood professionals, verified in your district.</h1>
        <p>
          MyDistrict connects households with KYC-verified plumbers, electricians, appliance technicians, and local specialists with upfront pricing and doorstep OTP verification.
        </p>
      </section>

      <section className="grid-3">
        <div className="card">
          <span className="pill pill-blue">Step 1</span>
          <h3 style={{ margin: "10px 0 6px" }}>Search & Compare</h3>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>
            Filter verified providers by district, pincode, rating, and service category with transparent base pricing.
          </p>
        </div>
        <div className="card">
          <span className="pill pill-blue">Step 2</span>
          <h3 style={{ margin: "10px 0 6px" }}>Book & Pay Your Way</h3>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>
            Schedule a visit slot and pay either online via Razorpay or in cash after the work is completed.
          </p>
        </div>
        <div className="card">
          <span className="pill pill-blue">Step 3</span>
          <h3 style={{ margin: "10px 0 6px" }}>OTP-Verified Completion</h3>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>
            Share your 6-digit completion code only after you are satisfied with the job, then leave a rating.
          </p>
        </div>
      </section>

      <section className="card">
        <h2 style={{ margin: "0 0 10px", fontSize: 20 }}>Our Verification Standards</h2>
        <p style={{ margin: "0 0 14px", color: "#475569", lineHeight: 1.7 }}>
          Every provider on MyDistrict undergoes government ID verification, address verification, and category-specific certificate checks before appearing in public search results. Private KYC documents are encrypted and never exposed to customers.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a href="/providers" className="btn">Browse Verified Providers</a>
          <a href="/become-provider" className="btn btn-outline">Apply as a Provider</a>
        </div>
      </section>
    </div>
  );
}
