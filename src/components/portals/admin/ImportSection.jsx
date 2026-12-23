import { useEffect, useState } from "react";
import { Download, Upload } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, LoadingState, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { formatDateTime, label } from "@/lib/format";
import { usePagedList } from "./shared.jsx";

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function ImportReport({ report, typeLabel }) {
  const isDry = report.dryRun;
  const cols = report.records.length > 0 ? Object.keys(report.records[0]).slice(0, 8) : [];
  return (
    <div className="ptStack">
      <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
        <h3 className="ptSubHeading">{isDry ? "Validation result (dry run)" : "Import result"} · {typeLabel}</h3>
        <PortalBadge tone={report.invalid > 0 ? "warning" : "success"}>
          {report.invalid > 0 ? `${report.invalid} row(s) with errors` : "No row errors"}
        </PortalBadge>
      </div>
      <dl className="ptDetailList ptDetailList--three">
        <div><dt>Rows in file</dt><dd>{report.totalRows}</dd></div>
        <div><dt>{isDry ? "Rows ready to import" : "Rows imported"}</dt><dd><strong>{report.created}</strong></dd></div>
        <div><dt>Rows with errors</dt><dd>{report.invalid}</dd></div>
      </dl>
      {isDry ? (
        <Notice tone="info">This was a dry run. Nothing was saved. Review the results, fix any errors in your CSV, then run the import. Valid rows are imported and invalid rows are reported — nothing is discarded silently.</Notice>
      ) : (
        <Notice tone="success">The import was saved to the database and recorded in the import history. Rows with errors were not imported; correct them and import them again.</Notice>
      )}
      {report.warnings?.length > 0 ? (
        <Notice tone="warning">
          <strong>Warnings</strong>
          {report.warnings.map((warning, index) => <p key={index}>{warning}</p>)}
        </Notice>
      ) : null}

      {report.accounts?.length > 0 ? (
        <div>
          <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
            <h3 className="ptSubHeading">New portal accounts ({report.accounts.length})</h3>
            <button
              type="button"
              className="ptBtn ptBtn--outline ptBtn--sm"
              onClick={() => downloadCsv(`import-${report.type}-accounts.csv`, [
                ["row", "name", "email", "role", "temporaryPassword"],
                ...report.accounts.map((account) => [account.row, account.name, account.email, account.role, account.temporaryPassword || "set by school"]),
              ])}
            >
              <Download size={14} aria-hidden="true" />
              Download credentials CSV
            </button>
          </div>
          <Notice tone="warning">Temporary passwords are shown only in this response and are never stored. Download or copy them now and share them securely. Users must change their password at first sign-in.</Notice>
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead><tr><th scope="col">Row</th><th scope="col">Name</th><th scope="col">Email (username)</th><th scope="col">Role</th><th scope="col">Temporary password</th></tr></thead>
              <tbody>
                {report.accounts.map((account, index) => (
                  <tr key={index}>
                    <td>{account.row}</td>
                    <td><strong>{account.name}</strong></td>
                    <td>{account.email}</td>
                    <td>{label(account.role)}</td>
                    <td><span className="ptMono ptTempPassword">{account.temporaryPassword || "Chosen by school"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {report.errors?.length > 0 ? (
        <div>
          <h3 className="ptSubHeading">Row errors ({report.errors.length}{report.invalid > report.errors.length ? ` of ${report.invalid}` : ""})</h3>
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead><tr><th scope="col">CSV row</th><th scope="col">Column</th><th scope="col">Problem</th></tr></thead>
              <tbody>
                {report.errors.slice(0, 100).map((entry, index) => (
                  <tr key={index}>
                    <td>{entry.row}</td>
                    <td><span className="ptMono">{entry.column || "—"}</span></td>
                    <td>{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.errors.length > 100 ? <p className="ptBodyText">Showing the first 100 errors. Fix these and re-run the import to see the rest.</p> : null}
        </div>
      ) : null}

      {report.records?.length > 0 ? (
        <div>
          <h3 className="ptSubHeading">{isDry ? "Preview of records to create" : "Records created"} ({report.records.length} shown)</h3>
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead><tr>{cols.map((col) => <th key={col} scope="col">{col}</th>)}</tr></thead>
              <tbody>
                {report.records.slice(0, 25).map((record, index) => (
                  <tr key={index}>{cols.map((col) => <td key={col}>{String(record[col] ?? "—")}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.records.length > 25 ? <p className="ptBodyText">Showing the first 25 of {report.records.length} records.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export default function ImportSection() {
  const typesState = useAsync((signal) => api.get("/admin/import/types", { signal }), []);
  const history = usePagedList("/admin/import/history");
  const { toast, showToast, clearToast } = useToast();
  const [type, setType] = useState("students");
  const [source, setSource] = useState("file");
  const [file, setFile] = useState(null);
  const [pasted, setPasted] = useState("");
  const [inputKey, setInputKey] = useState(0);
  const [report, setReport] = useState(null);
  const [reportError, setReportError] = useState("");
  const [busy, setBusy] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const types = typesState.data?.items ?? [];
  const currentType = types.find((entry) => entry.type === type);
  const isDryRunResult = Boolean(report?.dryRun);

  useEffect(() => {
    setReport(null);
    setReportError("");
    setFile(null);
    setPasted("");
    setInputKey((value) => value + 1);
  }, [type]);

  async function runImport(dryRun) {
    setReportError("");
    if (source === "file" && !file) {
      setReportError("Choose a CSV file to upload first.");
      return;
    }
    if (source === "paste" && pasted.trim().length === 0) {
      setReportError("Paste the CSV contents (including the header row) first.");
      return;
    }
    setBusy(dryRun ? "validate" : "commit");
    try {
      const body = source === "file" ? (() => { const form = new FormData(); form.append("file", file); return form; })() : { csv: pasted, filename: "pasted.csv" };
      const response = await api.post(`/admin/import/${type}${dryRun ? "?dryRun=true" : ""}`, body);
      setReport(response.report);
      setConfirmOpen(false);
      showToast(response.message);
      if (!dryRun) {
        history.reload();
        setFile(null);
        setPasted("");
        setInputKey((value) => value + 1);
      }
    } catch (error) {
      setConfirmOpen(false);
      if (error?.report) setReport(error.report);
      setReportError(errorMessage(error));
      if (!dryRun) showToast(errorMessage(error), "danger");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard title="Import school records" subtitle="Bring existing records in from a CSV file (Excel files must be saved as CSV first)">
        {typesState.loading ? <LoadingState /> : null}
        {typesState.error ? <ErrorState message={errorMessage(typesState.error)} onRetry={typesState.reload} /> : null}
        {types.length > 0 ? (
          <div className="ptTabBar" role="tablist" aria-label="Import type">
            {types.map((entry) => (
              <button key={entry.type} type="button" role="tab" aria-selected={type === entry.type} className={`ptTabBtn ${type === entry.type ? "is-active" : ""}`} onClick={() => setType(entry.type)}>
                {entry.label}
              </button>
            ))}
          </div>
        ) : null}
        {currentType ? (
          <div className="ptStack">
            <p className="ptBodyText">{currentType.description}</p>
            <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
              <h3 className="ptSubHeading">Expected columns</h3>
              <a className="ptBtn ptBtn--outline ptBtn--sm" href={`/api/admin/import/templates/${type}`} download>
                <Download size={14} aria-hidden="true" />
                Download CSV template
              </a>
            </div>
            <div className="ptTableWrap">
              <table className="ptTable">
                <thead><tr><th scope="col">Column</th><th scope="col">Required</th><th scope="col">Example</th><th scope="col">Notes</th></tr></thead>
                <tbody>
                  {currentType.columns.map((column) => (
                    <tr key={column.name}>
                      <td><span className="ptMono">{column.name}</span></td>
                      <td>{column.required ? <PortalBadge tone="warning">Required</PortalBadge> : <span className="ptMuted">Optional</span>}</td>
                      <td>{column.example || "—"}</td>
                      <td>{column.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Notice tone="info">Up to 2,000 rows and 2 MB per file. Always run <strong>Validate (dry run)</strong> first: it checks every row and rolls everything back, so nothing is saved until you confirm the import.</Notice>
          </div>
        ) : null}
      </PortalCard>

      <PortalCard title="Upload & validate" subtitle="Choose a CSV file or paste CSV text">
        <div className="ptMiniForm">
          <div className="ptSearchField" style={{ minWidth: 0 }}>
            <div className="ptInlineActions" role="group" aria-label="CSV source">
              <button type="button" className={`ptBtn ptBtn--sm ${source === "file" ? "ptBtn--primary" : "ptBtn--outline"}`} onClick={() => setSource("file")}>Upload CSV file</button>
              <button type="button" className={`ptBtn ptBtn--sm ${source === "paste" ? "ptBtn--primary" : "ptBtn--outline"}`} onClick={() => setSource("paste")}>Paste CSV text</button>
            </div>
          </div>

          {source === "file" ? (
            <div className="ptField">
              <label htmlFor="import-file">CSV file (.csv, up to 2 MB)</label>
              <input key={inputKey} id="import-file" type="file" accept=".csv,text/csv,text/plain" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
              {file ? <p className="ptFieldHint">Selected: {file.name} ({Math.ceil(file.size / 1024)} KB)</p> : null}
            </div>
          ) : (
            <div className="ptField">
              <label htmlFor="import-paste">Paste CSV contents (first line = column headers)</label>
              <textarea id="import-paste" rows={7} value={pasted} onChange={(event) => setPasted(event.target.value)} placeholder={`admissionNumber,firstName,lastName,gender,className\nADM-2026-00050,Amara,Okafor,FEMALE,JSS 1A`} spellCheck="false" />
            </div>
          )}

          {reportError ? <Notice tone="danger">{reportError}</Notice> : null}

          <div className="ptInlineActions">
            <button type="button" className="ptBtn ptBtn--outline" onClick={() => runImport(true)} disabled={busy !== null}>
              <Upload size={15} aria-hidden="true" />
              {busy === "validate" ? "Validating…" : "Validate (dry run)"}
            </button>
            <button type="button" className="ptBtn ptBtn--primary" onClick={() => setConfirmOpen(true)} disabled={busy !== null || !currentType}>
              {busy === "commit" ? "Importing…" : `Import ${currentType ? currentType.label.toLowerCase() : "rows"}`}
            </button>
            <p className="ptSaveHint">Validation and import both report every row that cannot be imported. Duplicate or invalid rows are never discarded silently.</p>
          </div>
        </div>
      </PortalCard>

      {report ? (
        <PortalCard title="Import report" subtitle={currentType ? currentType.label : report.type}>
          <ImportReport report={report} typeLabel={currentType?.label ?? report.type} />
        </PortalCard>
      ) : null}

      <PortalCard title="Import history" subtitle="Completed imports (dry runs are not recorded)" flush>
        {history.loading ? <LoadingState /> : null}
        {history.error ? <ErrorState message={errorMessage(history.error)} onRetry={history.reload} /> : null}
        {history.data && (history.data.items ?? []).length === 0 ? (
          <EmptyState icon={Upload} title="No imports completed yet">Completed imports will appear here with their file name, row counts and who ran them.</EmptyState>
        ) : null}
        {(history.data?.items ?? []).length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr><th scope="col">When</th><th scope="col">Type</th><th scope="col">File</th><th scope="col" className="ptNum">Rows</th><th scope="col" className="ptNum">Created</th><th scope="col" className="ptNum">With errors</th><th scope="col">By</th></tr>
              </thead>
              <tbody>
                {history.data.items.map((batch) => (
                  <tr key={batch.id}>
                    <td>{formatDateTime(batch.createdAt)}</td>
                    <td><strong>{batch.label}</strong></td>
                    <td>{batch.filename || "Pasted CSV"}</td>
                    <td className="ptNum">{batch.totalRows}</td>
                    <td className="ptNum ptNum--credit">{batch.createdRows}</td>
                    <td className="ptNum">{batch.errorRows > 0 ? <PortalBadge tone="warning">{batch.errorRows}</PortalBadge> : "0"}</td>
                    <td>{batch.createdBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {history.data ? (
          <Pagination page={history.data.pagination.page} totalPages={history.data.pagination.totalPages} total={history.data.pagination.total} pageSize={history.data.pagination.pageSize} onChange={history.setPage} />
        ) : null}
      </PortalCard>

      {confirmOpen ? (
        <ConfirmDialog
          title={`Import ${currentType?.label.toLowerCase() ?? "rows"} now?`}
          message={
            isDryRunResult && report.dryRun
              ? `Your dry run found ${report.created} valid row(s) and ${report.invalid} row(s) with errors. Confirming will create ${report.created} record(s). Invalid rows will be reported and skipped. This writes to the live database.`
              : "This writes the CSV rows to the live database. Valid rows are created; rows with errors are reported and skipped. Run a dry run first if you have not checked the file yet."
          }
          confirmLabel="Import now"
          tone="primary"
          busy={busy === "commit"}
          onConfirm={() => runImport(false)}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
