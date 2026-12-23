import { useState } from "react";
import { Receipt } from "lucide-react";
import { PortalBadge, PortalCard, StatCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, ReceiptDialog, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { badgeTone, currentMonthInput, formatDate, formatNaira, label } from "@/lib/format";
import { FilterSelect, PAYMENT_METHODS, SearchField, usePagedList } from "./shared.jsx";

function ReverseDialog({ payment, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (reason.trim().length < 3) {
      setError("Enter the reason for reversing this payment (at least 3 characters).");
      return;
    }
    setBusy(true);
    try {
      const response = await api.post(`/admin/fees/payments/${payment.id}/reverse`, { reason: reason.trim() });
      onDone(response);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Reverse payment"
      subtitle={`${payment.studentName} · Receipt ${payment.receiptNumber || "—"} · ${formatNaira(payment.amount)}`}
      onClose={busy ? undefined : onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="reverse-form" className="ptBtn ptBtn--danger" disabled={busy}>{busy ? "Reversing…" : "Reverse payment"}</button>
        </>
      }
    >
      <form id="reverse-form" className="ptMiniForm" onSubmit={submit} noValidate>
        <Notice tone="warning">Reversing keeps the payment and receipt on record but marks them reversed. The invoice balance increases by {formatNaira(payment.amount)}, and the parent's fee summary updates.</Notice>
        <Field label="Reason for reversal" htmlFor="reverse-reason" error={error} required>
          <textarea id="reverse-reason" rows={3} value={reason} maxLength={300} onChange={(event) => { setReason(event.target.value); if (error) setError(""); }} placeholder="e.g. Cheque returned unpaid by the bank." />
        </Field>
      </form>
    </Modal>
  );
}

export default function PaymentsSection() {
  const list = usePagedList("/admin/fees/payments", { initialFilters: { method: "" } });
  const summaryState = useAsync((signal) => api.get("/admin/fees/summary", { signal }), []);
  const { toast, showToast, clearToast } = useToast();
  const [receipt, setReceipt] = useState(null);
  const [receiptBusyId, setReceiptBusyId] = useState(null);
  const [reversing, setReversing] = useState(null);
  const items = list.data?.items ?? [];
  const summary = summaryState.data;

  async function openReceipt(payment) {
    if (!payment.receiptId) return;
    setReceiptBusyId(payment.id);
    try {
      const response = await api.get(`/admin/fees/receipts/${payment.receiptId}`);
      setReceipt(response.receipt);
    } catch (err) {
      showToast(errorMessage(err), "danger");
    } finally {
      setReceiptBusyId(null);
    }
  }

  function handleReversed(response) {
    setReversing(null);
    showToast(response.message);
    list.reload();
    summaryState.reload();
  }

  return (
    <div className="ptStack">
      {summary ? (
        <div className="ptStatsGrid ptStatsGrid--three">
          <StatCard label="Payments this month" value={formatNaira(summary.paymentsThisMonth.total)} hint={`${summary.paymentsThisMonth.count} payment(s) in ${formatDate(`${currentMonthInput()}-01`)}`} icon={Receipt} tone="teal" />
          <StatCard label="Collected (all time)" value={formatNaira(summary.collected)} hint={`${summary.collectionRate}% of invoiced fees`} icon={Receipt} tone="navy" />
          <StatCard label="Outstanding" value={formatNaira(summary.outstanding)} hint={`${summary.statusCounts.UNPAID} unpaid · ${summary.statusCounts.PARTIAL} part paid invoices`} icon={Receipt} tone="gold" />
        </div>
      ) : null}

      <PortalCard title="Payments & receipts" subtitle="Every payment recorded by the school office" flush>
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by receipt, payment number, reference or student" id="payments-search" />
          <FilterSelect id="payments-method" label="Filter by payment method" value={list.filters.method} onChange={(value) => list.setFilter("method", value)}>
            <option value="">All methods</option>
            {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{label(method)}</option>)}
          </FilterSelect>
        </div>
        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? (
          <EmptyState icon={Receipt} title="No payments found">
            {list.search || list.filters.method ? "No payment matches your filters." : "Recorded fee payments will appear here with their receipts."}
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Receipt</th>
                  <th scope="col">Student</th>
                  <th scope="col">Invoice</th>
                  <th scope="col">Date</th>
                  <th scope="col">Method</th>
                  <th scope="col" className="ptNum">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((payment) => (
                  <tr key={payment.id}>
                    <td><span className="ptMono">{payment.receiptNumber || "—"}</span><span className="ptCellStack"><span>{payment.paymentNumber}</span></span></td>
                    <td><strong>{payment.studentName}</strong><span className="ptCellStack"><span>{payment.admissionNumber}</span></span></td>
                    <td><span className="ptMono">{payment.invoiceNumber}</span></td>
                    <td>{formatDate(payment.paidAt)}</td>
                    <td>{label(payment.method)}{payment.reference ? <span className="ptCellStack"><span>{payment.reference}</span></span> : null}</td>
                    <td className="ptNum"><strong>{formatNaira(payment.amount)}</strong></td>
                    <td>
                      <PortalBadge tone={badgeTone(payment.status)}>{label(payment.status)}</PortalBadge>
                      {payment.status === "REVERSED" && payment.reversalReason ? <span className="ptCellStack"><span>{payment.reversalReason}</span></span> : null}
                    </td>
                    <td>
                      <div className="ptTableActions">
                        {payment.receiptId ? (
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => openReceipt(payment)} disabled={receiptBusyId === payment.id}>
                            {receiptBusyId === payment.id ? "Loading…" : "Receipt"}
                          </button>
                        ) : null}
                        {payment.status === "COMPLETED" ? (
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setReversing(payment)}>Reverse</button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {list.data ? (
          <Pagination page={list.data.pagination.page} totalPages={list.data.pagination.totalPages} total={list.data.pagination.total} pageSize={list.data.pagination.pageSize} onChange={list.setPage} />
        ) : null}
      </PortalCard>

      {receipt ? <ReceiptDialog receipt={receipt} onClose={() => setReceipt(null)} /> : null}
      {reversing ? <ReverseDialog payment={reversing} onClose={() => setReversing(null)} onDone={handleReversed} /> : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
