import { useState } from "react";
import { ArrowRight, ChartColumn } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { badgeTone, formatDateTime, label } from "@/lib/format";
import { FilterSelect, SearchField, useOptionLists, usePagedList } from "./shared.jsx";

const STATUSES = ["DRAFT", "SUBMITTED", "APPROVED", "PUBLISHED", "RETURNED", "EMPTY"];

function ReturnNoteDialog({ assessment, onClose, onReturn, busy }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal
      title="Return results to the teacher"
      subtitle={`${assessment.subjectName} · ${assessment.className} · ${assessment.termName}`}
      onClose={busy ? undefined : onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button
            type="button"
            className="ptBtn ptBtn--primary"
            disabled={busy}
            onClick={() => {
              if (note.trim().length < 3) {
                setError("Explain what the teacher needs to correct (at least 3 characters).");
                return;
              }
              onReturn(note.trim());
            }}
          >
            {busy ? "Returning…" : "Return for correction"}
          </button>
        </>
      }
    >
      <div className="ptMiniForm">
        <Notice tone="info">The teacher will be notified and can edit the results again. Parents will not see the results until they are resubmitted, approved and published.</Notice>
        <Field label="Reason for returning" htmlFor="return-note" error={error} required>
          <textarea id="return-note" rows={3} value={note} maxLength={500} onChange={(event) => { setNote(event.target.value); if (error) setError(""); }} placeholder="e.g. Exam scores for three students are missing." />
        </Field>
      </div>
    </Modal>
  );
}

function AssessmentReviewDialog({ assessmentId, onClose, onChanged, showToast }) {
  const boardState = useAsync((signal) => api.get(`/admin/results/assessment/${assessmentId}`, { signal }), [assessmentId]);
  const board = boardState.data;
  const [actionBusy, setActionBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnBusy, setReturnBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editValues, setEditValues] = useState({ caScore: "", examScore: "", teacherRemark: "" });
  const [editError, setEditError] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  async function runAction(type) {
    setActionBusy(true);
    try {
      const response = await api.post(`/admin/results/assessment/${assessmentId}/${type}`, {});
      boardState.setData(response);
      setConfirm(null);
      showToast(response.message);
      onChanged();
    } catch (error) {
      setConfirm(null);
      showToast(errorMessage(error), "danger");
    } finally {
      setActionBusy(false);
    }
  }

  async function runReturn(note) {
    setReturnBusy(true);
    try {
      const response = await api.post(`/admin/results/assessment/${assessmentId}/return`, { note });
      boardState.setData(response);
      setReturnOpen(false);
      showToast(response.message);
      onChanged();
    } catch (error) {
      showToast(errorMessage(error), "danger");
    } finally {
      setReturnBusy(false);
    }
  }

  function startEdit(result) {
    setEditing(result.id);
    setEditError("");
    setEditValues({
      caScore: result.caScore == null ? "" : String(result.caScore),
      examScore: result.examScore == null ? "" : String(result.examScore),
      teacherRemark: result.teacherRemark || "",
    });
  }

  async function saveEdit(result) {
    setEditError("");
    setEditBusy(true);
    try {
      const response = await api.patch(`/admin/results/assessment/${assessmentId}/results/${result.id}`, {
        caScore: editValues.caScore === "" ? null : Number(editValues.caScore),
        examScore: editValues.examScore === "" ? null : Number(editValues.examScore),
        teacherRemark: editValues.teacherRemark.trim() || null,
      });
      boardState.setData(response);
      setEditing(null);
      showToast(response.message);
      onChanged();
    } catch (error) {
      setEditError(errorMessage(error));
    } finally {
      setEditBusy(false);
    }
  }

  const assessment = board?.assessment;
  const permissions = board?.permissions;
  const reviewNote = board?.results.find((result) => result.reviewNote)?.reviewNote;

  return (
    <Modal
      title={assessment ? `${assessment.subjectName} · ${assessment.className}` : "Review results"}
      subtitle={assessment ? `${assessment.title} · ${assessment.sessionName} · ${assessment.termName} · Teacher: ${assessment.teacher?.name || "not assigned"}` : "Loading…"}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose}>Close</button>
          {permissions?.canReturn ? (
            <button type="button" className="ptBtn ptBtn--outline" onClick={() => setReturnOpen(true)} disabled={actionBusy}>Return to teacher</button>
          ) : null}
          {permissions?.canApprove ? (
            <button type="button" className="ptBtn ptBtn--primary" onClick={() => setConfirm("approve")} disabled={actionBusy}>Approve results</button>
          ) : null}
          {permissions?.canPublish ? (
            <button type="button" className="ptBtn ptBtn--primary" onClick={() => setConfirm("publish")} disabled={actionBusy}>Publish to parents</button>
          ) : null}
        </>
      }
    >
      {boardState.loading ? <LoadingState /> : null}
      {boardState.error ? <ErrorState message={errorMessage(boardState.error)} onRetry={boardState.reload} /> : null}
      {board ? (
        <div className="ptStack">
          <div className="ptInlineActions" style={{ justifyContent: "space-between" }}>
            <PortalBadge tone={badgeTone(assessment.status)}>{label(assessment.status)}</PortalBadge>
            <span className="ptMuted">CA max {assessment.caMax} · Exam max {assessment.examMax} · Updated {formatDateTime(board.results[0]?.submittedAt || board.results[0]?.publishedAt || new Date().toISOString())}</span>
          </div>

          <dl className="ptDetailList ptDetailList--three">
            <div><dt>Results entered</dt><dd>{board.summary.entries} of {board.summary.entries}</dd></div>
            <div><dt>Average total</dt><dd>{board.summary.average == null ? "—" : board.summary.average}</dd></div>
            <div><dt>Highest / lowest</dt><dd>{board.summary.highest == null ? "—" : `${board.summary.highest} / ${board.summary.lowest}`}</dd></div>
            <div><dt>Pass rate (≥ 50%)</dt><dd>{board.summary.passRate == null ? "—" : `${board.summary.passRate}%`}</dd></div>
            <div><dt>Grading system</dt><dd>{board.grading ? board.grading.name : "Not configured"}</dd></div>
            <div><dt>Review status</dt><dd>{label(assessment.status)}</dd></div>
          </dl>

          {assessment.status === "SUBMITTED" ? <Notice tone="info">These results were submitted by the teacher and are waiting for approval. Check the scores, then approve. Approval does not show results to parents — publish them when you are ready.</Notice> : null}
          {assessment.status === "APPROVED" ? <Notice tone="success">Results are approved. Publish them so parents can see them and print report cards.</Notice> : null}
          {assessment.status === "PUBLISHED" ? <Notice tone="success">Results are published. Parents can now view them and print the report card.</Notice> : null}
          {assessment.status === "RETURNED" ? (
            <Notice tone="warning">
              <strong>Returned to the teacher for correction.</strong>
              {reviewNote ? <> Note: “{reviewNote}”</> : null} The teacher must resubmit before these results can be approved.
            </Notice>
          ) : null}
          {assessment.status === "DRAFT" ? <Notice tone="warning">The teacher is still working on these results (draft). Nothing can be approved or published until they are submitted.</Notice> : null}

          {board.results.length === 0 ? (
            <EmptyState icon={ChartColumn} title="No results entered yet" />
          ) : (
            <div className="ptTableWrap">
              <table className="ptTable ptTable--scores">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col" className="ptNum">CA</th>
                    <th scope="col" className="ptNum">Exam</th>
                    <th scope="col" className="ptNum">Total</th>
                    <th scope="col">Grade</th>
                    <th scope="col">Remark</th>
                    <th scope="col">Teacher remark</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {board.results.map((result) => {
                    const isEditing = editing === result.id;
                    const editable = ["DRAFT", "RETURNED"].includes(result.status);
                    return (
                      <tr key={result.id}>
                        <td><strong>{result.studentName}</strong><span className="ptCellStack"><span>{result.admissionNumber}</span></span></td>
                        <td className="ptNum">
                          {isEditing ? (
                            <input className="ptScoreInput" type="number" min={0} max={assessment.caMax} step="0.5" aria-label={`CA score for ${result.studentName}`} value={editValues.caScore} onChange={(event) => setEditValues((v) => ({ ...v, caScore: event.target.value }))} />
                          ) : result.caScore == null ? "—" : `${result.caScore} / ${assessment.caMax}`}
                        </td>
                        <td className="ptNum">
                          {isEditing ? (
                            <input className="ptScoreInput" type="number" min={0} max={assessment.examMax} step="0.5" aria-label={`Exam score for ${result.studentName}`} value={editValues.examScore} onChange={(event) => setEditValues((v) => ({ ...v, examScore: event.target.value }))} />
                          ) : result.examScore == null ? "—" : `${result.examScore} / ${assessment.examMax}`}
                        </td>
                        <td className="ptNum"><strong>{result.total ?? "—"}</strong></td>
                        <td><PortalBadge tone={result.grade === "A" ? "success" : result.grade === "F" ? "danger" : "info"}>{result.grade || "—"}</PortalBadge></td>
                        <td>{result.remark || "—"}</td>
                        <td>
                          {isEditing ? (
                            <input className="ptScoreInput ptRemarkInput" type="text" maxLength={200} aria-label={`Teacher remark for ${result.studentName}`} value={editValues.teacherRemark} onChange={(event) => setEditValues((v) => ({ ...v, teacherRemark: event.target.value }))} />
                          ) : (result.teacherRemark || <span className="ptMuted">—</span>)}
                        </td>
                        <td><PortalBadge tone={badgeTone(result.status)}>{label(result.status)}</PortalBadge></td>
                        <td>
                          {editable && !isEditing ? (
                            <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => startEdit(result)}>Correct</button>
                          ) : null}
                          {isEditing ? (
                            <div className="ptTableActions">
                              <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => saveEdit(result)} disabled={editBusy}>{editBusy ? "Saving…" : "Save"}</button>
                              <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setEditing(null)} disabled={editBusy}>Cancel</button>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {editError ? <Notice tone="danger">{editError}</Notice> : null}
          <p className="ptBodyText">Administrators can correct marks only while results are draft or returned. Submitted, approved and published results are locked.</p>
        </div>
      ) : null}

      {returnOpen && assessment ? (
        <ReturnNoteDialog assessment={assessment} onClose={() => setReturnOpen(false)} onReturn={runReturn} busy={returnBusy} />
      ) : null}
      {confirm === "approve" ? (
        <ConfirmDialog
          title="Approve these results?"
          message={`${board?.summary.entries ?? 0} result entries for ${assessment?.subjectName} · ${assessment?.className} will be marked approved. Parents will not see them until you publish.`}
          confirmLabel="Approve results"
          tone="primary"
          busy={actionBusy}
          onConfirm={() => runAction("approve")}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
      {confirm === "publish" ? (
        <ConfirmDialog
          title="Publish results to parents?"
          message={`Approved results for ${assessment?.subjectName} · ${assessment?.className} (${assessment?.termName}) will become visible in the Parent Portal and parents will be notified. Published results cannot be edited or returned.`}
          confirmLabel="Publish to parents"
          tone="primary"
          busy={actionBusy}
          onConfirm={() => runAction("publish")}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </Modal>
  );
}

export default function ResultsReviewSection() {
  const list = usePagedList("/admin/results", { initialFilters: { status: "", termId: "", classId: "" } });
  const { classes, terms } = useOptionLists({ classes: true, sessions: true });
  const [reviewId, setReviewId] = useState(null);
  const { toast, showToast, clearToast } = useToast();
  const items = list.data?.items ?? [];
  const statusCounts = list.data?.statusCounts ?? {};
  const totalAssessments = Object.values(statusCounts).reduce((sum, value) => sum + value, 0);

  return (
    <div className="ptStack">
      <PortalCard
        title="Results review & publication"
        subtitle="Review results submitted by teachers, approve them and publish report cards to parents"
        flush
      >
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search by class or subject" id="results-search" />
          <FilterSelect id="results-term" label="Filter by term" value={list.filters.termId} onChange={(value) => list.setFilter("termId", value)}>
            <option value="">All terms</option>
            {terms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}
          </FilterSelect>
          <FilterSelect id="results-class" label="Filter by class" value={list.filters.classId} onChange={(value) => list.setFilter("classId", value)}>
            <option value="">All classes</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </FilterSelect>
        </div>

        <div className="ptStatusTabs" role="group" aria-label="Filter results by status">
          <button type="button" className={`ptStatusTab ${list.filters.status === "" ? "is-active" : ""}`} onClick={() => list.setFilter("status", "")}>
            All <span>{totalAssessments}</span>
          </button>
          {STATUSES.map((status) => (
            <button key={status} type="button" className={`ptStatusTab ${list.filters.status === status ? "is-active" : ""}`} onClick={() => list.setFilter("status", status)}>
              {label(status)} <span>{statusCounts[status] ?? 0}</span>
            </button>
          ))}
        </div>

        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? (
          <EmptyState icon={ChartColumn} title="No results sheets match these filters">
            Teachers create results sheets from the Teacher Portal. When they submit results for approval, they appear here.
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Class · Subject</th>
                  <th scope="col">Term</th>
                  <th scope="col" className="ptNum">Entries</th>
                  <th scope="col" className="ptNum">Average</th>
                  <th scope="col" className="ptNum">Pass rate</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.className} · {row.subjectName}</strong><span className="ptCellStack"><span>{row.title}</span></span></td>
                    <td>{row.sessionName} · {row.termName}</td>
                    <td className="ptNum">{row.entries}</td>
                    <td className="ptNum">{row.average == null ? "—" : row.average}</td>
                    <td className="ptNum">{row.passRate == null ? "—" : `${row.passRate}%`}</td>
                    <td><PortalBadge tone={badgeTone(row.status)}>{label(row.status)}</PortalBadge></td>
                    <td>
                      <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setReviewId(row.id)}>
                        Review
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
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

      {reviewId ? (
        <AssessmentReviewDialog assessmentId={reviewId} onClose={() => setReviewId(null)} onChanged={list.reload} showToast={showToast} />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}
