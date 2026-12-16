"use client";
import { ServiceDetailsBadges } from "./ServiceSpecificUI";
import { CompletionProofCard } from "./service-modules/CompletionProofCard";

export interface InvoiceData {
  invoiceNumber: string;
  bookingId: string;
  issuedAt: string;
  district: string;
  serviceName: string;
  consumerName: string;
  providerName: string;
  skillCardNumber?: string | null;
  addressText: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  priceQuoted: number;
  priceFinal: number;
  couponCode?: string | null;
  discountAmount?: number;
  walletUsed?: number;
  serviceDetails?: Record<string, unknown> | null;
  quoteItems?: Array<{ label: string; qty: number; unitPrice: number }> | null;
  completionPhotoUrls?: string[];
  completionProof?: Record<string, unknown> | null;
  warrantyUntil?: string | null;
}

export function InvoiceModal({
  invoice,
  onClose,
}: {
  invoice: InvoiceData | null;
  onClose: () => void;
}) {
  if (!invoice) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(15,23,42,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: 560,
          maxHeight: "90vh",
          overflowY: "auto",
          display: "grid",
          gap: 14,
          padding: 24,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div>
            <span className="pill pill-green">✓ Verified MyDistrict Receipt</span>
            <h2 style={{ margin: "8px 0 2px", fontSize: 20 }}>{invoice.invoiceNumber}</h2>
            <div style={{ fontSize: 12.5, color: "#64748b" }}>
              Issued {new Date(invoice.issuedAt).toLocaleString()} · {invoice.district}
            </div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div style={{ borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)", padding: "12px 0", display: "grid", gap: 6, fontSize: 13.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#64748b" }}>Service</span>
            <strong>{invoice.serviceName}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#64748b" }}>Provider</span>
            <strong>
              {invoice.providerName}
              {invoice.skillCardNumber ? ` (${invoice.skillCardNumber})` : ""}
            </strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#64748b" }}>Customer</span>
            <strong>{invoice.consumerName}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ color: "#64748b" }}>Address</span>
            <span style={{ textAlign: "right" }}>{invoice.addressText}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#64748b" }}>Payment</span>
            <strong>{invoice.paymentMode} · {invoice.paymentStatus}</strong>
          </div>
        </div>

        <ServiceDetailsBadges details={invoice.serviceDetails} />

        <CompletionProofCard
          mode="consumer"
          bookingId={invoice.bookingId}
          existingPhotos={invoice.completionPhotoUrls ?? []}
          existingProof={invoice.completionProof ?? null}
        />

        {Array.isArray(invoice.quoteItems) && invoice.quoteItems.length > 0 && (
          <div style={{ background: "#f8fafc", padding: 12, borderRadius: 10, display: "grid", gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b" }}>ITEMIZED ESTIMATE</div>
            {invoice.quoteItems.map((it, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span>{it.qty}× {it.label}</span>
                <strong>₹{it.qty * it.unitPrice}</strong>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "grid", gap: 4, fontSize: 13.5 }}>
          {(invoice.discountAmount ?? 0) > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
              <span>Coupon ({invoice.couponCode})</span>
              <strong>-₹{invoice.discountAmount}</strong>
            </div>
          )}
          {(invoice.walletUsed ?? 0) > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", color: "#15803d" }}>
              <span>Wallet Credit Used</span>
              <strong>-₹{invoice.walletUsed}</strong>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 17, fontWeight: 800, paddingTop: 6, borderTop: "1px dashed var(--border)" }}>
            <span>Total Payable / Paid</span>
            <span>₹{invoice.priceFinal}</span>
          </div>
        </div>

        {invoice.warrantyUntil && (
          <div className="alert alert-ok" style={{ margin: 0, fontSize: 12.5 }}>
            🛡️ 7-Day Workmanship Warranty active until{" "}
            <strong>{new Date(invoice.warrantyUntil).toLocaleDateString()}</strong>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-sm" onClick={() => window.print()}>
            🖨️ Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
