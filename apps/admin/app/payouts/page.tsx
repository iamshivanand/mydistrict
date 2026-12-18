"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { downloadCsv } from "../../lib/csvExport";
import AdminShell from "../AdminShell";

interface PayoutRow {
  id: string;
  sourceType: string;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  upiOrBankRef?: string | null;
  status: "PENDING" | "PROCESSING" | "PAID";
  note?: string | null;
  settledAt?: string | null;
  createdAt: string;
  recipient?: { name?: string | null; phone: string; role: string };
}

interface Pagination {
  page: number;
  total: number;
  hasMore: boolean;
  nextPage: number | null;
}

const TABS = ["PENDING", "PROCESSING", "PAID", "ALL"] as const;

export default function AdminPayoutsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("PENDING");
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refMap, setRefMap] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const fetchPage = useCallback(async (pageNum: number, append: boolean, statusTab: string) => {
    const qs = new URLSearchParams({ page: String(pageNum), limit: "25" });
    if (statusTab !== "ALL") qs.set("status", statusTab);
    const d = await adminApi().get<{ payouts: PayoutRow[]; pagination: Pagination }>(`/admin/payouts?${qs.toString()}`);
    setPayouts((prev) => (append ? [...prev, ...(d.payouts ?? [])] : d.payouts ?? []));
    setPagination(d.pagination ?? null);
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchPage(1, false, tab)
      .catch((e) => setMsg(String(e)))
      .finally(() => setLoading(false));
  }, [tab, fetchPage]);

  const loadMore = useCallback(async () => {
    if (!pagination?.hasMore || !pagination.nextPage || loadingMore) return;
    setLoadingMore(true);
    try {
      await fetchPage(pagination.nextPage, true, tab);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination, loadingMore, fetchPage, tab]);

  const sentinelRef = useInfiniteScroll({
    hasMore: Boolean(pagination?.hasMore),
    loadingMore,
    onLoadMore: loadMore,
  });

  async function settle(id: string, status: "PROCESSING" | "PAID") {
    try {
      await adminApi().post(`/admin/payouts/${id}/settle`, {
        status,
        upiOrBankRef: refMap[id] ?? "",
      });
      setMsg(`Payout marked as ${status}.`);
      await fetchPage(1, false, tab);
    } catch (e) {
      setMsg(String(e));
    }
  }

  return (
    <AdminShell title="Payouts & Commission Ledger" breadcrumb="Payouts">
      {msg ? <div className="msg msg-info">{msg}</div> : null}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`btn ${tab === t ? "btn-primary" : "btn-ghost"} btn-sm`}
            >
              {t}
            </button>
          ))}
        </div>
        {payouts.length > 0 && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              downloadCsv(
                `mydistrict-payouts-${tab.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
                ["ID", "Recipient", "Phone", "Source", "Gross", "Fee", "Net", "Status", "Ref"],
                payouts.map((p) => [
                  p.id,
                  p.recipient?.name || "",
                  p.recipient?.phone || "",
                  p.sourceType,
                  p.grossAmount,
                  p.platformFee,
                  p.netAmount,
                  p.status,
                  p.upiOrBankRef || "",
                ])
              )
            }
          >
            📥 Export UPI/NEFT Batch (CSV)
          </button>
        )}
      </div>

      {loading ? (
        <div className="loading"><div className="spinner" /></div>
      ) : payouts.length === 0 ? (
        <div className="table-card" style={{ padding: 28, textAlign: "center", color: "var(--muted)" }}>
          No {tab.toLowerCase()} payout records.
        </div>
      ) : (
        <div className="table-card">
          <div className="table-header">
            <span className="table-title">Settlements ({pagination?.total ?? payouts.length})</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => downloadCsv(
                "payouts.csv",
                ["ID", "Recipient", "Phone", "Source", "Gross", "Fee", "Net", "Status", "UTR"],
                payouts.map((p) => [p.id, p.recipient?.name ?? "", p.recipient?.phone ?? "", p.sourceType, p.grossAmount, p.platformFee, p.netAmount, p.status, p.upiOrBankRef ?? ""])
              )}
            >
              ⬇ Export CSV
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Source &amp; Note</th>
                <th>Gross / Fee / Net</th>
                <th>UPI / Bank UTR</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{p.recipient?.name || "Partner"}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{p.recipient?.phone}</div>
                  </td>
                  <td>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{p.sourceType}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{p.note || "—"}</div>
                  </td>
                  <td>
                    <div>₹{p.grossAmount} − ₹{p.platformFee} fee</div>
                    <div style={{ fontWeight: 700, color: "#15803d" }}>Net: ₹{p.netAmount}</div>
                  </td>
                  <td>
                    {p.status === "PAID" ? (
                      <span style={{ fontSize: 12 }}>{p.upiOrBankRef || "Settled"}</span>
                    ) : (
                      <input
                        placeholder="UPI / UTR Ref"
                        style={{ padding: "5px 8px", border: "1px solid var(--border)", borderRadius: 6, width: 140 }}
                        value={refMap[p.id] ?? p.upiOrBankRef ?? ""}
                        onChange={(e) => setRefMap((m) => ({ ...m, [p.id]: e.target.value }))}
                      />
                    )}
                  </td>
                  <td>
                    <span className={`badge ${p.status === "PAID" ? "badge-green" : "badge-yellow"}`}>
                      {p.status}
                    </span>
                  </td>
                  <td>
                    {p.status !== "PAID" ? (
                      <button className="btn btn-primary btn-sm" onClick={() => settle(p.id, "PAID")}>
                        Mark Paid
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>
                        {p.settledAt ? new Date(p.settledAt).toLocaleDateString() : "Done"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div ref={sentinelRef} style={{ padding: 12, textAlign: "center", fontSize: 12, color: "var(--muted)" }}>
            {loadingMore ? "Loading more payouts…" : pagination?.hasMore ? "" : `Showing all ${payouts.length} payouts`}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
