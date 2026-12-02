"use client";
import { useEffect, useState } from "react";
import { createApiClient } from "@mydistrict/api-client";

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function BecomeProvider() {
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [services, setServices] = useState<{ id: string; name: string }[]>([]);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch(`${baseUrl}/catalog/districts`).then((r) => r.json()).then((d) => setDistricts(d.districts ?? [])).catch(() => {});
    fetch(`${baseUrl}/catalog/services`).then((r) => r.json()).then((d) => setServices(d.services ?? [])).catch(() => {});
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const token = localStorage.getItem("md_token");
      const client = createApiClient({ baseUrl, getToken: () => token });
      await client.postForm("/providers/onboard", fd);
      setMsg("Submitted! Admin will review your ID + address.");
    } catch (err) { setMsg(String((err as Error).message)); }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <div className="card">
        <h1 className="section-title" style={{ fontSize: 24, marginBottom: 6 }}>Become a Verified Provider</h1>
        <p style={{ color: "#64748b", fontSize: 14, marginTop: 0, marginBottom: 20 }}>
          Login with Phone OTP first. Upload ID proof, address proof, and a selfie for manual admin verification.
        </p>

        <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
          <div>
            <label className="field-label">Display Name</label>
            <input className="input" name="displayName" placeholder="e.g. Sharma Electricals" required />
          </div>
          <div>
            <label className="field-label">Bio (experience & skills)</label>
            <input className="input" name="bio" placeholder="10+ years experience..." />
          </div>
          <div className="grid-2">
            <div>
              <label className="field-label">Full Address</label>
              <input className="input" name="addressLine" placeholder="Shop / House address" required />
            </div>
            <div>
              <label className="field-label">Pincode</label>
              <input className="input" name="pincode" placeholder="6-digit pincode" required pattern="\d{6}" />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label className="field-label">District</label>
              <select className="select" name="districtId" required>
                <option value="">Select district</option>
                {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">UPI ID for Payouts</label>
              <input className="input" name="bankUpiId" placeholder="name@upi" />
            </div>
          </div>
          <div className="grid-2">
            <div>
              <label className="field-label">ID Type</label>
              <select className="select" name="idType">
                <option value="AADHAAR">Aadhaar</option>
                <option value="PAN">PAN</option>
                <option value="DL">Driving Licence</option>
                <option value="VOTER">Voter ID</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="field-label">ID Number (masked ok)</label>
              <input className="input" name="idNumber" placeholder="XXXX-XXXX-1234" />
            </div>
          </div>
          <div>
            <label className="field-label">Services Offered (Ctrl+click multiple)</label>
            <select className="select" name="serviceIds" multiple required style={{ minHeight: 96 }}>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="grid-2">
            <div>
              <label className="field-label">ID Front *</label>
              <input className="input" type="file" name="idFront" accept="image/*,.pdf" required />
            </div>
            <div>
              <label className="field-label">ID Back</label>
              <input className="input" type="file" name="idBack" accept="image/*,.pdf" />
            </div>
            <div>
              <label className="field-label">Address Proof *</label>
              <input className="input" type="file" name="addressProof" accept="image/*,.pdf" required />
            </div>
            <div>
              <label className="field-label">Selfie *</label>
              <input className="input" type="file" name="selfie" accept="image/*" required />
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#475569" }}>
            <input type="checkbox" name="consentAccepted" value="true" required />
            I consent to KYC verification and public display of my provider profile.
          </label>
          <button type="submit" className="btn" style={{ width: "100%" }}>Submit for Approval</button>
        </form>
        {msg && <div className="alert">{msg}</div>}
      </div>
    </div>
  );
}
