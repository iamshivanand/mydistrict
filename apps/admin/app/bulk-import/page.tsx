"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

interface District {
  id: string;
  name: string;
}

const SAMPLE_CSV = `9811112201,Mohan Verma,Mohan Electrician & Wiring,INDIVIDUAL,,Civil Lines Bareilly,243001
9811112202,Gupta Tent House,Gupta Tent & Catering Services,SHOP,Gupta Tent & Sound,Rajendra Nagar Bareilly,243005`;

export default function BulkImportPage() {
  const [districts, setDistricts] = useState<District[]>([]);
  const [districtId, setDistrictId] = useState("");
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [autoApprove, setAutoApprove] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState("");

  useEffect(() => {
    adminApi()
      .get<{ districts: District[] }>("/catalog/districts")
      .then((d) => {
        setDistricts(d.districts ?? []);
        if (d.districts?.[0]?.id) setDistrictId(d.districts[0].id);
      })
      .catch(() => {});
  }, []);

  function parseRows() {
    return csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [phone, name, displayName, providerType, shopName, addressLine, pincodeCode] = line
          .split(",")
          .map((c) => c.trim());
        return {
          phone,
          name,
          displayName: displayName || name,
          providerType: (providerType === "SHOP" ? "SHOP" : "INDIVIDUAL") as "INDIVIDUAL" | "SHOP",
          shopName: shopName || undefined,
          addressLine: addressLine || "Bareilly",
          pincodeCode: pincodeCode || "243001",
          autoApprove,
        };
      });
  }

  async function submitImport() {
    if (!districtId) {
      setResult("Please select a district first.");
      return;
    }
    const rows = parseRows();
    if (rows.length === 0) {
      setResult("No valid rows found.");
      return;
    }
    setSubmitting(true);
    setResult("");
    try {
      const res = await adminApi().post<{ created: number; skipped: number; errors: string[] }>(
        "/admin/providers/bulk-import",
        { districtId, rows }
      );
      setResult(`Imported ${res.created} providers (${res.skipped} skipped, ${res.errors.length} errors).`);
    } catch (e) {
      setResult(String(e));
    } finally {
      setSubmitting(false);
    }
  }

  const preview = parseRows();

  return (
    <AdminShell title="Bulk Assisted Provider Import" breadcrumb="Bulk Import">
      <div className="table-card" style={{ padding: 20, marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>CSV Assisted Onboarding</h3>
        <p style={{ color: "var(--muted)", fontSize: 13 }}>
          Format: <code>phone,ownerName,displayName,INDIVIDUAL|SHOP,shopName,addressLine,pincode</code>
        </p>

        <div style={{ display: "flex", gap: 16, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
          <label>
            District:{" "}
            <select
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid var(--border)" }}
            >
              {districts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} />
            Auto-approve imported providers
          </label>
        </div>

        <textarea
          rows={7}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 12.5, padding: 10, borderRadius: 8, border: "1px solid var(--border)" }}
        />

        <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center" }}>
          <button className="btn btn-primary" onClick={submitImport} disabled={submitting}>
            {submitting ? "Importing…" : `Import ${preview.length} Providers`}
          </button>
          {result ? <span style={{ fontWeight: 600 }}>{result}</span> : null}
        </div>
      </div>

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">Preview ({preview.length} rows)</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Phone</th>
              <th>Display Name</th>
              <th>Type</th>
              <th>Address &amp; Pincode</th>
            </tr>
          </thead>
          <tbody>
            {preview.map((r, i) => (
              <tr key={i}>
                <td>{r.phone}</td>
                <td>{r.displayName}</td>
                <td>{r.providerType}{r.shopName ? ` (${r.shopName})` : ""}</td>
                <td>{r.addressLine} · {r.pincodeCode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
