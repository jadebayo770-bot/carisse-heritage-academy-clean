import { useState } from "react";
import { Plus, Receipt, Wallet } from "lucide-react";
import { PortalBadge, PortalCard, StatCard } from "../PortalUI";
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  Notice,
  Pagination,
  ReceiptDialog,
  Toast,
} from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { badgeTone, currentMonthInput, formatDate, formatNaira, label, todayInput } from "@/lib/format";
import { FilterSelect, PAYMENT_METHODS, SearchField, useOptionLists, usePagedList } from "./shared.jsx";

function LineItemsEditor({ items, onChange, errors, prefix = "item" }) {
  const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  return (
    <div className="ptLineItems">
      <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
        <h3 className="ptSubHeading">Fee items</h3>
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onChange([...items, { name: "", amount: "" }])}>
          <Plus size={14} aria-hidden="true" />
          Add item
        </button>
      </div>
      {errors?.items ? <p className="ptFieldError" role="alert">{errors.items}</p> : null}
      <div className="ptTableWrap">
        <table className="ptTable">
          <thead>
            <tr><th scope="col">Item description</th><th scope="col">Amount (₦)</th><th scope="col"><span className="sr-only">Remove</span></th></tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={index}>
                <td>
                  <input
                    className="ptScoreInput ptRemarkInput"
                    type="text"
                    maxLength={80}
                    aria-label={`Fee item ${index + 1} description`}
                    placeholder="e.g. Tuition"
                    value={item.name}
                    onChange={(event) => onChange(items.map((entry, i) => (i === index ? { ...entry, name: event.target.value } : entry)))}
                  />
                  {errors?.items?.[index]?.name ? <p className="ptFieldError">{errors.items[index].name}</p> : null}
                </td>
                <td>
                  <input
                    className="ptScoreInput"
                    type="number"
                    min={1}
                    step="0.01"
                    aria-label={`Fee item ${index + 1} amount`}
                    placeholder="0"
                    value={item.amount}
                    onChange={(event) => onChange(items.map((entry, i) => (i === index ? { ...entry, amount: event.target.value } : entry)))}
                  />
                  {errors?.items?.[index]?.amount ? <p className="ptFieldError">{errors.items[index].amount}</p> : null}
                </td>
                <td>
                  <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" disabled={items.length === 1} onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th scope="row">Total per student</th><td colSpan={2}><strong>{formatNaira(total)}</strong></td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function validateItems(items) {
  const errors = {};
  const rows = [];
  items.forEach((item, index) => {
    const rowErrors = {};
    if (item.name.trim().length < 2) rowErrors.name = "Enter a description (at least 2 characters).";
    const amount = Number(item.amount);
    if (!Number.isFinite(amount) || amount <= 0) rowErrors.amount = "Enter an amount greater than zero.";
    if (Object.keys(rowErrors).length) {
      errors[index] = rowErrors;
    }
    rows.push({ name: item.name.trim(), amount });
  });
  if (!errors.items && Object.keys(errors).length) errors.items = "Please correct the highlighted fee items.";
  return { errors, rows };
}

function ScheduleFormDialog({ mode, schedule, terms, classes, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(() =>
    isEdit
      ? {
          title: schedule.title,
          termId: String(schedule.termId),
          classId: String(schedule.classId),
          dueDate: schedule.dueDate || "",
          notes: schedule.notes || "",
          items: schedule.items.map((item) => ({ name: item.name, amount: String(item.amount) })),
        }
      : { title: "", termId: "", classId: "", dueDate: "", notes: "", items: [{ name: "", amount: "" }] },
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function set(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (values.title.trim().length < 2) next.title = "Enter a title, e.g. First Term Fees 2026/2027.";
    if (!values.termId) next.termId = "Choose the term this schedule applies to.";
    if (!values.classId) next.classId = "Choose the class this schedule applies to.";
    const { errors: itemErrors, rows } = validateItems(values.items);
    Object.assign(next, itemErrors);
    setErrors(next);
    if (Object.keys(next).length) return;
    const payload = {
      title: values.title.trim(),
      dueDate: values.dueDate || null,
      notes: values.notes.trim() || null,
      items: rows,
    };
    if (!isEdit) {
      payload.termId = Number(values.termId);
      payload.classId = Number(values.classId);
    }
    setBusy(true);
    try {
      const response = isEdit
        ? await api.patch(`/admin/fees/structures/${schedule.id}`, payload)
        : await api.post("/admin/fees/structures", payload);
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors((current) => ({ ...current, ...error.fields }));
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit fee schedule" : "Create fee schedule"}
      subtitle={isEdit ? `${schedule.className} · ${schedule.sessionName} · ${schedule.termName}` : "Invoices are generated automatically for every active student in the class"}
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="schedule-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Create schedule & invoices"}</button>
        </>
      }
    >
      <form id="schedule-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Field label="Title" htmlFor="schedule-title" error={errors.title} required>
          <input id="schedule-title" type="text" value={values.title} onChange={(event) => set("title", event.target.value)} placeholder="e.g. First Term Fees 2026/2027" aria-invalid={Boolean(errors.title)} />
        </Field>
        {!isEdit ? (
          <div className="ptFormGrid">
            <Field label="Term" htmlFor="schedule-term" error={errors.termId} required>
              <select id="schedule-term" value={values.termId} onChange={(event) => set("termId", event.target.value)} aria-invalid={Boolean(errors.termId)}>
                <option value="">Choose a term</option>
                {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
              </select>
            </Field>
            <Field label="Class" htmlFor="schedule-class" error={errors.classId} required>
              <select id="schedule-class" value={values.classId} onChange={(event) => set("classId", event.target.value)} aria-invalid={Boolean(errors.classId)}>
                <option value="">Choose a class</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.stage} ({item.students} students)</option>)}
              </select>
            </Field>
          </div>
        ) : (
          <Notice tone="info">
            Fee items can only be edited while no payments have been recorded against the schedule. Each class and term can have only one fee schedule.
          </Notice>
        )}
        <Field label="Due date (optional)" htmlFor="schedule-due" error={errors.dueDate}>
          <input id="schedule-due" type="date" value={values.dueDate} onChange={(event) => set("dueDate", event.target.value)} />
        </Field>
        <LineItemsEditor items={values.items} onChange={(items) => { setValues((current) => ({ ...current, items })); setErrors((current) => ({ ...current, items: undefined })); }} errors={errors} />
        <Field label="Notes for parents (optional)" htmlFor="schedule-notes" error={errors.notes}>
          <textarea id="schedule-notes" rows={2} value={values.notes} maxLength={500} onChange={(event) => set("notes", event.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

function CustomInvoiceDialog({ students, terms, onClose, onSaved }) {
  const [values, setValues] = useState({ studentId: "", termId: "", dueDate: "", notes: "", items: [{ name: "", amount: "" }] });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    if (!values.studentId) next.studentId = "Choose a student.";
    if (!values.termId) next.termId = "Choose the term.";
    const { errors: itemErrors, rows } = validateItems(values.items);
    Object.assign(next, itemErrors);
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const response = await api.post("/admin/fees/invoices", {
        studentId: Number(values.studentId),
        termId: Number(values.termId),
        dueDate: values.dueDate || null,
        notes: values.notes.trim() || null,
        items: rows,
      });
      onSaved(`${response.message} Invoice ${response.invoice.invoiceNumber} · ${formatNaira(response.invoice.totalAmount)}.`);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors((current) => ({ ...current, ...error.fields }));
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Create a single invoice"
      subtitle="For extra charges not covered by the class fee schedule"
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="custom-invoice-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Creating…" : "Create invoice"}</button>
        </>
      }
    >
      <form id="custom-invoice-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <div className="ptFormGrid">
          <Field label="Student" htmlFor="invoice-student" error={errors.studentId} required>
            <select id="invoice-student" value={values.studentId} onChange={(event) => setValues((v) => ({ ...v, studentId: event.target.value }))}>
              <option value="">Choose a student</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>{student.name} · {student.admissionNumber}{student.className ? ` · ${student.className}` : ""}</option>
              ))}
            </select>
          </Field>
          <Field label="Term" htmlFor="invoice-term" error={errors.termId} required>
            <select id="invoice-term" value={values.termId} onChange={(event) => setValues((v) => ({ ...v, termId: event.target.value }))}>
              <option value="">Choose a term</option>
              {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
            </select>
          </Field>
          <Field label="Due date (optional)" htmlFor="invoice-due">
            <input id="invoice-due" type="date" value={values.dueDate} onChange={(event) => setValues((v) => ({ ...v, dueDate: event.target.value }))} />
          </Field>
        </div>
        <LineItemsEditor items={values.items} onChange={(items) => { setValues((v) => ({ ...v, items })); setErrors((current) => ({ ...current, items: undefined })); }} errors={errors} />
        <Field label="Notes (optional)" htmlFor="invoice-notes">
          <input id="invoice-notes" type="text" value={values.notes} maxLength={500} onChange={(event) => setValues((v) => ({ ...v, notes: event.target.value }))} />
        </Field>
      </form>
    </Modal>
  );
}

export function PaymentFormDialog({ invoice, onClose, onPaid }) {
  const balance = invoice.balance;
  const [values, setValues] = useState({
    amount: String(balance),
    method: "CASH",
    reference: "",
    paidAt: todayInput(),
    notes: "",
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  async function submit(event) {
    event.preventDefault();
    setFormError("");
    const next = {};
    const amount = Number(values.amount);
    if (!Number.isFinite(amount) || amount <= 0) next.amount = "Enter a payment amount greater than zero.";
    else if (amount > balance) next.amount = `The payment cannot exceed the outstanding balance of ${formatNaira(balance)}.`;
    if (!values.method) next.method = "Choose a payment method.";
    if (!values.paidAt) next.paidAt = "Choose the payment date.";
    else if (values.paidAt > todayInput()) next.paidAt = "The payment date cannot be in the future.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const response = await api.post("/admin/fees/payments", {
        invoiceId: invoice.id,
        amount,
        method: values.method,
        reference: values.reference.trim() || null,
        paidAt: values.paidAt,
        notes: values.notes.trim() || null,
      });
      onPaid(response);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Record a payment"
      subtitle={`${invoice.studentName} · Invoice ${invoice.invoiceNumber}`}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="payment-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Recording…" : "Record payment & issue receipt"}</button>
        </>
      }
    >
      <form id="payment-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <dl className="ptDetailList ptDetailList--three">
          <div><dt>Invoice total</dt><dd>{formatNaira(invoice.totalAmount)}</dd></div>
          <div><dt>Paid so far</dt><dd>{formatNaira(invoice.paidAmount)}</dd></div>
          <div><dt>Outstanding balance</dt><dd><strong>{formatNaira(balance)}</strong></dd></div>
        </dl>
        <div className="ptFormGrid">
          <Field label="Amount received (₦)" htmlFor="payment-amount" error={errors.amount} required>
            <input id="payment-amount" type="number" min={0.01} max={balance} step="0.01" value={values.amount} onChange={(event) => set("amount", event.target.value)} aria-invalid={Boolean(errors.amount)} />
          </Field>
          <Field label="Payment method" htmlFor="payment-method" error={errors.method} required>
            <select id="payment-method" value={values.method} onChange={(event) => set("method", event.target.value)}>
              {PAYMENT_METHODS.map((method) => <option key={method} value={method}>{label(method)}</option>)}
            </select>
          </Field>
          <Field label="Payment date" htmlFor="payment-date" error={errors.paidAt} required>
            <input id="payment-date" type="date" value={values.paidAt} max={todayInput()} onChange={(event) => set("paidAt", event.target.value)} aria-invalid={Boolean(errors.paidAt)} />
          </Field>
        </div>
        <Field label="Reference (optional)" htmlFor="payment-reference" error={errors.reference} hint="Bank teller number, POS reference or cheque number.">
          <input id="payment-reference" type="text" value={values.reference} maxLength={120} onChange={(event) => set("reference", event.target.value)} />
        </Field>
        <Field label="Notes (optional)" htmlFor="payment-notes" error={errors.notes}>
          <input id="payment-notes" type="text" value={values.notes} maxLength={500} onChange={(event) => set("notes", event.target.value)} />
        </Field>
        <Notice tone="info">A receipt is issued automatically. The balance and invoice status update immediately, and the parent is notified in the Parent Portal.</Notice>
      </form>
    </Modal>
  );
}

function InvoiceDetailDialog({ invoiceId, onClose, onPay }) {
  const { data, loading, error, reload } = useAsync((signal) => api.get(`/admin/fees/invoices/${invoiceId}`, { signal }), [invoiceId]);
  const invoice = data?.invoice;
  return (
    <Modal
      title={invoice ? `Invoice ${invoice.invoiceNumber}` : "Invoice"}
      subtitle={invoice ? `${invoice.studentName} · ${invoice.admissionNumber} · ${invoice.sessionName} · ${invoice.termName}` : "Loading…"}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>
          {invoice && invoice.balance > 0 ? (
            <button type="button" className="ptBtn ptBtn--primary" onClick={() => onPay(invoice)}>Record payment</button>
          ) : null}
        </>
      }
    >
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
      {invoice ? (
        <div className="ptStack">
          <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
            <PortalBadge tone={badgeTone(invoice.status)}>{label(invoice.status)}</PortalBadge>
            <span className="ptMuted">Due {formatDate(invoice.dueDate)}{invoice.notes ? ` · ${invoice.notes}` : ""}</span>
          </div>
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead><tr><th scope="col">Fee item</th><th scope="col" className="ptNum">Amount</th></tr></thead>
              <tbody>
                {invoice.items.map((item) => (
                  <tr key={item.id}><td>{item.description}</td><td className="ptNum">{formatNaira(item.amount)}</td></tr>
                ))}
                <tr><td>Payments received</td><td className="ptNum ptNum--credit">− {formatNaira(invoice.paidAmount)}</td></tr>
              </tbody>
              <tfoot>
                <tr><th scope="row">Balance remaining</th><td className="ptNum">{formatNaira(invoice.balance)}</td></tr>
              </tfoot>
            </table>
          </div>
          <div>
            <h3 className="ptSubHeading">Payments on this invoice</h3>
            {invoice.payments.length === 0 ? (
              <EmptyState icon={Receipt} title="No payments recorded yet" />
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead>
                    <tr><th scope="col">Receipt</th><th scope="col">Date</th><th scope="col">Method</th><th scope="col" className="ptNum">Amount</th><th scope="col">Status</th><th scope="col">Recorded by</th></tr>
                  </thead>
                  <tbody>
                    {invoice.payments.map((payment) => (
                      <tr key={payment.id}>
                        <td><span className="ptMono">{payment.receiptNumber || payment.paymentNumber}</span></td>
                        <td>{formatDate(payment.paidAt)}</td>
                        <td>{label(payment.method)}{payment.reference ? ` · ${payment.reference}` : ""}</td>
                        <td className="ptNum">{formatNaira(payment.amount)}</td>
                        <td><PortalBadge tone={badgeTone(payment.status)}>{label(payment.status)}</PortalBadge></td>
                        <td>{payment.recordedBy || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

export default function FeeManagementSection() {
  const summaryState = useAsync((signal) => api.get("/admin/fees/summary", { signal }), []);
  const structuresState = useAsync((signal) => api.get("/admin/fees/structures", { signal }), []);
  const studentsState = useAsync((signal) => api.get("/admin/students?pageSize=200", { signal }), []);
  const { classes, terms } = useOptionLists({ classes: true, sessions: true });
  const invoices = usePagedList("/admin/fees/invoices", { initialFilters: { status: "", classId: "" } });
  const { toast, showToast, clearToast } = useToast();
  const [scheduleForm, setScheduleForm] = useState(null);
  const [invoiceForm, setInvoiceForm] = useState(false);
  const [deletingSchedule, setDeletingSchedule] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [generatingId, setGeneratingId] = useState(null);
  const [viewingInvoiceId, setViewingInvoiceId] = useState(null);
  const [paying, setPaying] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const summary = summaryState.data;
  const structures = structuresState.data?.items ?? [];
  const invoiceRows = invoices.data?.items ?? [];
  const students = studentsState.data?.items ?? [];

  function refreshMoney() {
    summaryState.reload();
    structuresState.reload();
    invoices.reload();
  }

  async function generateMissing(schedule) {
    setGeneratingId(schedule.id);
    try {
      const response = await api.post(`/admin/fees/structures/${schedule.id}/invoices`, {});
      showToast(response.message);
      refreshMoney();
    } catch (err) {
      showToast(errorMessage(err), "danger");
    } finally {
      setGeneratingId(null);
    }
  }

  async function confirmDeleteSchedule() {
    if (!deletingSchedule) return;
    setDeleteBusy(true);
    try {
      const response = await api.delete(`/admin/fees/structures/${deletingSchedule.id}`);
      showToast(response.message);
      setDeletingSchedule(null);
      refreshMoney();
    } catch (err) {
      setDeletingSchedule(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setDeleteBusy(false);
    }
  }

  function handlePaid(response) {
    const invoice = paying;
    setPaying(null);
    setViewingInvoiceId(null);
    refreshMoney();
    showToast(response.message);
    if (response.receipt) setReceipt(response.receipt);
    else if (invoice) showToast(`Payment recorded for invoice ${invoice.invoiceNumber}.`, "success");
  }

  return (
    <div className="ptStack">
      {summaryState.loading ? <PortalCard><LoadingState /></PortalCard> : null}
      {summaryState.error ? <ErrorState message={errorMessage(summaryState.error)} onRetry={summaryState.reload} /> : null}
      {summary ? (
        <>
          <div className="ptStatsGrid">
            <StatCard label="Total invoiced" value={formatNaira(summary.invoiced)} hint={`${summary.invoiceCount} invoice${summary.invoiceCount === 1 ? "" : "s"}`} icon={Wallet} tone="navy" />
            <StatCard label="Total collected" value={formatNaira(summary.collected)} hint={`${summary.collectionRate}% collection rate`} icon={Receipt} tone="teal" />
            <StatCard label="Outstanding" value={formatNaira(summary.outstanding)} hint={`${summary.statusCounts.UNPAID} unpaid · ${summary.statusCounts.PARTIAL} part paid`} icon={Wallet} tone="gold" />
            <StatCard label="Collected this month" value={formatNaira(summary.paymentsThisMonth.total)} hint={`${summary.paymentsThisMonth.count} payment(s) in ${formatDate(`${currentMonthInput()}-01`)}`} icon={Receipt} tone="blue" />
          </div>

          <PortalCard title="Fee collection by class" subtitle="All invoices, current session placements" flush>
            {summary.byClass.length === 0 ? (
              <EmptyState icon={Wallet} title="No invoices have been issued yet" />
            ) : (
              <div className="ptTableWrap">
                <table className="ptTable">
                  <thead><tr><th scope="col">Class</th><th scope="col" className="ptNum">Invoiced</th><th scope="col" className="ptNum">Collected</th><th scope="col" className="ptNum">Outstanding</th></tr></thead>
                  <tbody>
                    {summary.byClass.map((row) => (
                      <tr key={row.className}>
                        <td><strong>{row.className}</strong></td>
                        <td className="ptNum">{formatNaira(row.invoiced)}</td>
                        <td className="ptNum ptNum--credit">{formatNaira(row.collected)}</td>
                        <td className="ptNum">{formatNaira(row.outstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PortalCard>
        </>
      ) : null}

      <PortalCard
        title="Fee schedules"
        subtitle="Termly fee structure per class. Creating a schedule generates invoices for active students."
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setScheduleForm({ mode: "create" })}>
            <Plus size={15} aria-hidden="true" />
            New fee schedule
          </button>
        }
      >
        {structuresState.loading ? <LoadingState /> : null}
        {structuresState.error ? <ErrorState message={errorMessage(structuresState.error)} onRetry={structuresState.reload} /> : null}
        {structuresState.data && structures.length === 0 ? (
          <EmptyState icon={Wallet} title="No fee schedules yet">
            Create a fee schedule for a class and term. Every active student in the class receives an invoice automatically.
          </EmptyState>
        ) : null}
      </PortalCard>

      {structures.map((schedule) => (
        <PortalCard
          key={schedule.id}
          title={schedule.title}
          subtitle={`${schedule.className} · ${schedule.sessionName} · ${schedule.termName} · Due ${formatDate(schedule.dueDate)}`}
          action={
            <div className="ptInlineActions">
              <PortalBadge tone={badgeTone(schedule.outstanding > 0 ? "UNPAID" : "PAID")}>{schedule.outstanding > 0 ? `${formatNaira(schedule.outstanding)} outstanding` : "Fully collected"}</PortalBadge>
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => generateMissing(schedule)} disabled={generatingId === schedule.id}>
                {generatingId === schedule.id ? "Generating…" : "Generate missing invoices"}
              </button>
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setScheduleForm({ mode: "edit", schedule })}>Edit</button>
              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeletingSchedule(schedule)}>Delete</button>
            </div>
          }
        >
          <dl className="ptDetailList ptDetailList--two" style={{ marginBottom: 14 }}>
            <div><dt>Invoices generated</dt><dd>{schedule.invoices}</dd></div>
            <div><dt>Total per student</dt><dd><strong>{formatNaira(schedule.total)}</strong></dd></div>
            <div><dt>Invoiced</dt><dd>{formatNaira(schedule.invoiced)}</dd></div>
            <div><dt>Collected / outstanding</dt><dd>{formatNaira(schedule.collected)} / {formatNaira(schedule.outstanding)}</dd></div>
          </dl>
          {schedule.notes ? <p className="ptBodyText" style={{ marginBottom: 12 }}><strong>Notes:</strong> {schedule.notes}</p> : null}
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead><tr><th scope="col">Fee item</th><th scope="col" className="ptNum">Amount</th></tr></thead>
              <tbody>
                {schedule.items.map((item) => (
                  <tr key={item.id}><td>{item.name}</td><td className="ptNum">{formatNaira(item.amount)}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><th scope="row">Total per student</th><td className="ptNum">{formatNaira(schedule.total)}</td></tr></tfoot>
            </table>
          </div>
        </PortalCard>
      ))}

      <PortalCard
        title="Invoices"
        subtitle="Student fee invoices, balances and payment status"
        action={
          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setInvoiceForm(true)}>
            <Plus size={15} aria-hidden="true" />
            Single invoice
          </button>
        }
        flush
      >
        <div className="ptToolbar">
          <SearchField value={invoices.search} onChange={invoices.setSearch} placeholder="Search by invoice number, student or admission number" id="invoices-search" />
          <FilterSelect id="invoices-status" label="Filter by status" value={invoices.filters.status} onChange={(value) => invoices.setFilter("status", value)}>
            <option value="">All statuses</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIAL">Part payment</option>
            <option value="PAID">Paid</option>
          </FilterSelect>
          <FilterSelect id="invoices-class" label="Filter by class" value={invoices.filters.classId} onChange={(value) => invoices.setFilter("classId", value)}>
            <option value="">All classes</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </FilterSelect>
        </div>
        {invoices.loading ? <LoadingState /> : null}
        {invoices.error ? <ErrorState message={errorMessage(invoices.error)} onRetry={invoices.reload} /> : null}
        {invoices.data && invoiceRows.length === 0 ? (
          <EmptyState icon={Receipt} title="No invoices match these filters" />
        ) : null}
        {invoiceRows.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Invoice</th>
                  <th scope="col">Student</th>
                  <th scope="col">Term</th>
                  <th scope="col" className="ptNum">Total</th>
                  <th scope="col" className="ptNum">Paid</th>
                  <th scope="col" className="ptNum">Balance</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {invoiceRows.map((invoice) => (
                  <tr key={invoice.id}>
                    <td><span className="ptMono">{invoice.invoiceNumber}</span><span className="ptCellStack"><span>Due {formatDate(invoice.dueDate)}</span></span></td>
                    <td><strong>{invoice.studentName}</strong><span className="ptCellStack"><span>{invoice.admissionNumber}</span></span></td>
                    <td>{invoice.sessionName} · {invoice.termName}</td>
                    <td className="ptNum">{formatNaira(invoice.totalAmount)}</td>
                    <td className="ptNum ptNum--credit">{formatNaira(invoice.paidAmount)}</td>
                    <td className="ptNum"><strong>{formatNaira(invoice.balance)}</strong></td>
                    <td><PortalBadge tone={badgeTone(invoice.status)}>{label(invoice.status)}</PortalBadge></td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setViewingInvoiceId(invoice.id)}>View</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setPaying(invoice)} disabled={invoice.balance <= 0}>Record payment</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {invoices.data ? (
          <Pagination page={invoices.data.pagination.page} totalPages={invoices.data.pagination.totalPages} total={invoices.data.pagination.total} pageSize={invoices.data.pagination.pageSize} onChange={invoices.setPage} />
        ) : null}
      </PortalCard>

      {scheduleForm ? (
        <ScheduleFormDialog
          mode={scheduleForm.mode}
          schedule={scheduleForm.schedule}
          terms={terms}
          classes={classes}
          onClose={() => setScheduleForm(null)}
          onSaved={(message) => { setScheduleForm(null); showToast(message); refreshMoney(); }}
        />
      ) : null}
      {invoiceForm ? (
        <CustomInvoiceDialog
          students={students}
          terms={terms}
          onClose={() => setInvoiceForm(false)}
          onSaved={(message) => { setInvoiceForm(false); showToast(message); refreshMoney(); }}
        />
      ) : null}
      {viewingInvoiceId ? (
        <InvoiceDetailDialog invoiceId={viewingInvoiceId} onClose={() => setViewingInvoiceId(null)} onPay={(invoice) => setPaying(invoice)} />
      ) : null}
      {paying ? <PaymentFormDialog invoice={paying} onClose={() => setPaying(null)} onPaid={handlePaid} /> : null}
      {receipt ? <ReceiptDialog receipt={receipt} onClose={() => setReceipt(null)} /> : null}
      {deletingSchedule ? (
        <ConfirmDialog
          title="Delete fee schedule?"
          message={`“${deletingSchedule.title}” for ${deletingSchedule.className} and its ${deletingSchedule.invoices} unpaid invoice(s) will be permanently deleted. Schedules with recorded payments cannot be deleted.`}
          confirmLabel="Delete schedule"
          busy={deleteBusy}
          onConfirm={confirmDeleteSchedule}
          onCancel={() => setDeletingSchedule(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
