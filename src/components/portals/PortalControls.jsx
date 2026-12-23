import { useEffect } from "react";
import { AlertTriangle, Check, Info, Printer, RefreshCw, X } from "lucide-react";
import { schoolConfig } from "@/config/school";
import { formatDate, formatNaira, label } from "@/lib/format";

/* Small shared controls used by the live portals. */

export function LoadingState({ label: text = "Loading…" }) {
  return (
    <div className="ptLoading" role="status" aria-live="polite">
      <span className="ptSpinner" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="ptErrorState" role="alert">
      <AlertTriangle size={20} aria-hidden="true" />
      <div>
        <p>{message || "This information could not be loaded."}</p>
        {onRetry ? (
          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={onRetry}>
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, title, children }) {
  return (
    <div className="ptEmpty">
      <Icon size={20} aria-hidden="true" />
      {title ? <strong>{title}</strong> : null}
      {children ? <p>{children}</p> : null}
    </div>
  );
}

export function Notice({ tone = "info", children }) {
  const Icon = tone === "success" ? Check : tone === "danger" || tone === "warning" ? AlertTriangle : Info;
  return (
    <div className={`ptNotice ptNotice--${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <Icon size={16} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Field({ label: text, htmlFor, error, hint, required, children, className = "" }) {
  return (
    <div className={`ptField ${className}`.trim()}>
      <label htmlFor={htmlFor}>
        {text}
        {required ? (
          <span className="ptReq" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? <p className="ptFieldHint">{hint}</p> : null}
      {error ? (
        <p className="ptFieldError" id={`${htmlFor}-error`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, footer, size = "md" }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);
  return (
    <div
      className="ptModalOverlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className={`ptModal ptModal--${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="ptModalHead">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="ptModalClose" onClick={onClose} aria-label="Close dialog">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="ptModalBody">{children}</div>
        {footer ? <footer className="ptModalFoot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel = "Confirm", tone = "danger", busy = false, onConfirm, onCancel }) {
  return (
    <Modal
      title={title}
      onClose={busy ? undefined : onCancel}
      size="sm"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`ptBtn ${tone === "danger" ? "ptBtn--danger" : "ptBtn--primary"}`} onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      <p className="ptModalText">{message}</p>
    </Modal>
  );
}

export function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => onClose?.(), 5000);
    return () => clearTimeout(timer);
  }, [toast, onClose]);
  if (!toast) return null;
  const Icon = toast.tone === "danger" ? AlertTriangle : Check;
  return (
    <div className={`ptToast ptToast--${toast.tone || "success"}`} role="status" aria-live="polite">
      <Icon size={16} aria-hidden="true" />
      <p>{toast.message}</p>
      <button type="button" onClick={onClose} aria-label="Dismiss message">
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export function Pagination({ page, totalPages, total, pageSize, onChange }) {
  if (!total || totalPages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="ptPager" aria-label="Pagination">
      <p>
        Showing {from}–{to} of {total}
      </p>
      <div className="ptPagerButtons">
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onChange(page - 1)} disabled={page <= 1}>
          Previous
        </button>
        <span>
          Page {page} of {totalPages}
        </span>
        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => onChange(page + 1)} disabled={page >= totalPages}>
          Next
        </button>
      </div>
    </nav>
  );
}

/** Printable receipt. `receipt` is the object returned by the API. */
export function ReceiptDialog({ receipt, onClose }) {
  if (!receipt) return null;
  return (
    <Modal
      title="Payment receipt"
      subtitle={`Receipt ${receipt.receiptNumber}`}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>
            Close
          </button>
          <button type="button" className="ptBtn ptBtn--primary" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" />
            Print receipt
          </button>
        </>
      }
    >
      <div className="ptPrintArea ptReceipt">
        <header className="ptReceiptHead">
          <p className="ptReceiptSchool">{schoolConfig.name}</p>
          <p>{schoolConfig.address}</p>
          <p>{schoolConfig.portalFooter.split("·")[1]?.trim() || schoolConfig.location}</p>
        </header>
        <div className="ptReceiptTitle">
          <h3>Official Receipt</h3>
          <div>
            <p>
              <strong>{receipt.receiptNumber}</strong>
            </p>
            <p>Issued {formatDate(receipt.issuedAt)}</p>
          </div>
        </div>
        {receipt.paymentStatus === "REVERSED" ? (
          <p className="ptReceiptReversed">
            This payment was reversed{receipt.reversalReason ? `: ${receipt.reversalReason}` : "."}
          </p>
        ) : null}
        <dl className="ptReceiptList">
          <div>
            <dt>Received from</dt>
            <dd>{receipt.studentName}</dd>
          </div>
          <div>
            <dt>Admission number</dt>
            <dd>{receipt.admissionNumber}</dd>
          </div>
          <div>
            <dt>Amount</dt>
            <dd className="ptReceiptAmount">{formatNaira(receipt.amount)}</dd>
          </div>
          <div>
            <dt>Payment method</dt>
            <dd>{label(receipt.method)}</dd>
          </div>
          {receipt.reference ? (
            <div>
              <dt>Reference</dt>
              <dd>{receipt.reference}</dd>
            </div>
          ) : null}
          <div>
            <dt>Payment date</dt>
            <dd>{formatDate(receipt.paidAt)}</dd>
          </div>
          <div>
            <dt>Invoice</dt>
            <dd>{receipt.invoiceNumber || "—"}</dd>
          </div>
          <div>
            <dt>Term</dt>
            <dd>{[receipt.termName, receipt.sessionName].filter(Boolean).join(" · ") || "—"}</dd>
          </div>
          <div>
            <dt>Payment reference no.</dt>
            <dd>{receipt.paymentNumber}</dd>
          </div>
        </dl>
        <footer className="ptReceiptFoot">
          <p>Thank you. Please keep this receipt for your records.</p>
          <p>Issued by: {receipt.issuedBy || "School Office"}</p>
          <p>This receipt confirms payment recorded by the school. It is not valid if the payment is reversed.</p>
        </footer>
      </div>
    </Modal>
  );
}
