const FAQS = [
  {
    q: "How do I sign in to MyDistrict?",
    a: "Click Sign In and enter your 10-digit Indian mobile number. You will receive a 6-digit OTP to verify your identity—no password required.",
  },
  {
    q: "What is the 6-digit Completion OTP?",
    a: "Each booking generates a private 6-digit completion code visible in My Bookings. Share it with your provider at your doorstep only after the job is finished.",
  },
  {
    q: "Can I pay in cash after the service?",
    a: "Yes. You can choose either Cash on Completion (Offline) or Online Payment (Razorpay) when creating a booking.",
  },
  {
    q: "How do I cancel a booking?",
    a: "Open My Bookings while the booking is in REQUESTED or CONFIRMED status and click Cancel Booking.",
  },
  {
    q: "How do professionals join MyDistrict?",
    a: "Sign in with your mobile number, visit Become Provider, submit your ID & address proof along with your service categories, and wait for admin KYC approval.",
  },
];

export default function HelpPage() {
  return (
    <div style={{ display: "grid", gap: 22, maxWidth: 820, margin: "0 auto" }}>
      <div className="card">
        <span className="pill pill-blue" style={{ marginBottom: 10 }}>Help Center</span>
        <h1 style={{ margin: "0 0 8px", fontSize: 26 }}>Frequently Asked Questions</h1>
        <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
          Answers on bookings, OTP safety, payments, and provider verification.
        </p>
      </div>

      <div className="card">
        {FAQS.map((item) => (
          <details className="faq-item" key={item.q} open>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>

      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h3 style={{ margin: "0 0 4px" }}>Ready to book a service?</h3>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
            Explore verified professionals in your district.
          </p>
        </div>
        <a href="/providers" className="btn">Browse Services →</a>
      </div>
    </div>
  );
}
