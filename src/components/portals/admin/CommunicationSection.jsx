import { useState } from "react";
import { Calendar, Inbox, Megaphone, Plus } from "lucide-react";
import { PortalBadge, PortalCard } from "../PortalUI";
import { ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, Notice, Pagination, Toast } from "../PortalControls";
import { api, errorMessage } from "@/lib/api";
import { useAsync, useToast } from "@/lib/hooks";
import { badgeTone, formatDate, formatDateTime, label } from "@/lib/format";
import { FilterSelect, SearchField, usePagedList } from "./shared.jsx";

/* ------------------------------------------------------------ announcements */

function AnnouncementFormDialog({ mode, item, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(
    isEdit
      ? { title: item.title, body: item.body, audience: item.audience, tag: item.tag || "", isPinned: item.isPinned, publish: true }
      : { title: "", body: "", audience: "ALL", tag: "", isPinned: false, publish: true },
  );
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
    if (values.title.trim().length < 3) next.title = "Enter a title (at least 3 characters).";
    if (values.body.trim().length < 3) next.body = "Write the announcement message.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = {
        title: values.title.trim(),
        body: values.body.trim(),
        audience: values.audience,
        tag: values.tag.trim() || null,
        isPinned: values.isPinned,
      };
      const response = isEdit
        ? await api.patch(`/admin/announcements/${item.id}`, payload)
        : await api.post("/admin/announcements", { ...payload, publish: values.publish });
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit announcement" : "New announcement"}
      subtitle={isEdit ? "Changes apply to the saved announcement" : "Published announcements notify the selected audience in their portal"}
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="announcement-form" className="ptBtn ptBtn--primary" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save changes" : values.publish ? "Publish announcement" : "Save as draft"}
          </button>
        </>
      }
    >
      <form id="announcement-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Field label="Title" htmlFor="announcement-title" error={errors.title} required>
          <input id="announcement-title" type="text" value={values.title} maxLength={160} onChange={(event) => set("title", event.target.value)} placeholder="e.g. Mid-term break dates" aria-invalid={Boolean(errors.title)} />
        </Field>
        <Field label="Message" htmlFor="announcement-body" error={errors.body} required>
          <textarea id="announcement-body" rows={6} value={values.body} maxLength={5000} onChange={(event) => set("body", event.target.value)} placeholder="Write the notice for parents, teachers or everyone." aria-invalid={Boolean(errors.body)} />
        </Field>
        <div className="ptFormGrid">
          <Field label="Audience" htmlFor="announcement-audience" error={errors.audience} required>
            <select id="announcement-audience" value={values.audience} onChange={(event) => set("audience", event.target.value)}>
              <option value="ALL">Everyone (parents and teachers)</option>
              <option value="PARENTS">Parents and guardians</option>
              <option value="TEACHERS">Teachers</option>
            </select>
          </Field>
          <Field label="Tag (optional)" htmlFor="announcement-tag" error={errors.tag} hint="Short label shown on the announcement, e.g. Event, Academic.">
            <input id="announcement-tag" type="text" value={values.tag} maxLength={40} onChange={(event) => set("tag", event.target.value)} />
          </Field>
        </div>
        <label className="ptInlineCheck" htmlFor="announcement-pinned">
          <input id="announcement-pinned" type="checkbox" checked={values.isPinned} onChange={(event) => set("isPinned", event.target.checked)} />
          <span>Pin this announcement to the top of lists</span>
        </label>
        {!isEdit ? (
          <label className="ptInlineCheck" htmlFor="announcement-publish">
            <input id="announcement-publish" type="checkbox" checked={values.publish} onChange={(event) => set("publish", event.target.checked)} />
            <span>Publish immediately (untick to save as a draft first)</span>
          </label>
        ) : null}
      </form>
    </Modal>
  );
}

export function AnnouncementsSection() {
  const list = usePagedList("/admin/announcements", { initialFilters: { status: "" } });
  const { toast, showToast, clearToast } = useToast();
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const items = list.data?.items ?? [];

  async function togglePublish(item, action) {
    if (action === "unpublish") {
      setConfirmAction(item);
      return;
    }
    setActionBusyId(item.id);
    try {
      const response = await api.post(`/admin/announcements/${item.id}/publish`, {});
      showToast(response.message);
      list.reload();
    } catch (err) {
      showToast(errorMessage(err), "danger");
    } finally {
      setActionBusyId(null);
    }
  }

  async function confirmUnpublish() {
    if (!confirmAction) return;
    setActionBusyId(confirmAction.id);
    try {
      const response = await api.post(`/admin/announcements/${confirmAction.id}/unpublish`, {});
      showToast(response.message);
      setConfirmAction(null);
      list.reload();
    } catch (err) {
      setConfirmAction(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setActionBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      const response = await api.delete(`/admin/announcements/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      list.reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="Announcements & notices"
        subtitle="Write notices for parents and teachers. Published announcements appear in their portals."
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <Plus size={15} aria-hidden="true" />
            New announcement
          </button>
        }
        flush
      >
        <div className="ptToolbar">
          <SearchField value={list.search} onChange={list.setSearch} placeholder="Search announcements" id="announcements-search" />
          <FilterSelect id="announcements-status" label="Filter by status" value={list.filters.status} onChange={(value) => list.setFilter("status", value)}>
            <option value="">All statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </FilterSelect>
        </div>
        {list.loading ? <LoadingState /> : null}
        {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
        {list.data && items.length === 0 ? (
          <EmptyState icon={Megaphone} title="No announcements found">
            {list.search || list.filters.status ? "No announcement matches your filters." : "Create your first announcement to keep parents and teachers informed."}
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Announcement</th>
                  <th scope="col">Audience</th>
                  <th scope="col">Status</th>
                  <th scope="col">Published</th>
                  <th scope="col">Author</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.title}</strong>
                      <span className="ptCellStack"><span>{item.tag}{item.isPinned ? " · Pinned" : ""}</span></span>
                    </td>
                    <td>{label(item.audience)}</td>
                    <td><PortalBadge tone={badgeTone(item.status)}>{label(item.status)}</PortalBadge></td>
                    <td>{item.publishedAt ? formatDateTime(item.publishedAt) : <span className="ptMuted">Not published</span>}</td>
                    <td>{item.author || "—"}</td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", item })}>Edit</button>
                        {item.status === "PUBLISHED" ? (
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => togglePublish(item, "unpublish")} disabled={actionBusyId === item.id}>Unpublish</button>
                        ) : (
                          <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => togglePublish(item, "publish")} disabled={actionBusyId === item.id}>Publish</button>
                        )}
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(item)}>Delete</button>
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

      {form ? (
        <AnnouncementFormDialog
          mode={form.mode}
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); showToast(message); list.reload(); }}
        />
      ) : null}
      {confirmAction ? (
        <ConfirmDialog
          title="Unpublish announcement?"
          message={`“${confirmAction.title}” will be archived and immediately removed from parent and teacher portals. You can publish it again later.`}
          confirmLabel="Unpublish"
          tone="primary"
          busy={actionBusyId === confirmAction.id}
          onConfirm={confirmUnpublish}
          onCancel={() => setConfirmAction(null)}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete announcement?"
          message={`“${deleting.title}” will be permanently deleted. If it is published, it will no longer be visible in any portal.`}
          confirmLabel="Delete announcement"
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}

/* ------------------------------------------------------------ events / calendar */

function EventFormDialog({ mode, item, onClose, onSaved }) {
  const isEdit = mode === "edit";
  const [values, setValues] = useState(
    isEdit
      ? {
          title: item.title,
          description: item.description || "",
          location: item.location || "",
          startDate: item.startDate,
          endDate: item.endDate || "",
          startTime: item.startTime || "",
          type: item.type,
          audience: item.audience,
        }
      : { title: "", description: "", location: "", startDate: "", endDate: "", startTime: "", type: "EVENT", audience: "ALL" },
  );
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
    if (values.title.trim().length < 3) next.title = "Enter an event title.";
    if (!values.startDate) next.startDate = "Choose a start date.";
    if (values.endDate && values.startDate && values.endDate < values.startDate) next.endDate = "End date cannot be before the start date.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const payload = {
        title: values.title.trim(),
        description: values.description.trim() || null,
        location: values.location.trim() || null,
        startDate: values.startDate,
        endDate: values.endDate || null,
        startTime: values.startTime || null,
        type: values.type,
        audience: values.audience,
      };
      const response = isEdit ? await api.patch(`/admin/events/${item.id}`, payload) : await api.post("/admin/events", payload);
      onSaved(response.message);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length) setErrors(error.fields);
      else setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={isEdit ? "Edit calendar event" : "Add calendar event"}
      subtitle="Events appear in the parent and teacher portals"
      onClose={busy ? undefined : onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="ptBtn ptBtn--outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="event-form" className="ptBtn ptBtn--primary" disabled={busy}>{busy ? "Saving…" : isEdit ? "Save changes" : "Add event"}</button>
        </>
      }
    >
      <form id="event-form" className="ptMiniForm" onSubmit={submit} noValidate>
        {formError ? <Notice tone="danger">{formError}</Notice> : null}
        <Field label="Title" htmlFor="event-title" error={errors.title} required>
          <input id="event-title" type="text" value={values.title} maxLength={160} onChange={(event) => set("title", event.target.value)} placeholder="e.g. Parent–teacher meeting" aria-invalid={Boolean(errors.title)} />
        </Field>
        <Field label="Description (optional)" htmlFor="event-description" error={errors.description}>
          <textarea id="event-description" rows={2} value={values.description} maxLength={1000} onChange={(event) => set("description", event.target.value)} />
        </Field>
        <div className="ptFormGrid">
          <Field label="Start date" htmlFor="event-start" error={errors.startDate} required>
            <input id="event-start" type="date" value={values.startDate} onChange={(event) => set("startDate", event.target.value)} aria-invalid={Boolean(errors.startDate)} />
          </Field>
          <Field label="End date (optional)" htmlFor="event-end" error={errors.endDate} hint="Leave blank for single-day events.">
            <input id="event-end" type="date" value={values.endDate} min={values.startDate || undefined} onChange={(event) => set("endDate", event.target.value)} aria-invalid={Boolean(errors.endDate)} />
          </Field>
          <Field label="Start time (optional)" htmlFor="event-time" error={errors.startTime}>
            <input id="event-time" type="time" value={values.startTime} onChange={(event) => set("startTime", event.target.value)} />
          </Field>
          <Field label="Location (optional)" htmlFor="event-location" error={errors.location}>
            <input id="event-location" type="text" value={values.location} maxLength={160} onChange={(event) => set("location", event.target.value)} placeholder="e.g. School hall" />
          </Field>
          <Field label="Type" htmlFor="event-type" error={errors.type}>
            <select id="event-type" value={values.type} onChange={(event) => set("type", event.target.value)}>
              {["EVENT", "HOLIDAY", "EXAM", "MEETING", "TERM"].map((type) => <option key={type} value={type}>{label(type)}</option>)}
            </select>
          </Field>
          <Field label="Audience" htmlFor="event-audience" error={errors.audience}>
            <select id="event-audience" value={values.audience} onChange={(event) => set("audience", event.target.value)}>
              <option value="ALL">Everyone</option>
              <option value="PARENTS">Parents and guardians</option>
              <option value="TEACHERS">Teachers</option>
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export function CalendarSection() {
  const { data, loading, error, reload } = useAsync((signal) => api.get("/admin/events", { signal }), []);
  const { toast, showToast, clearToast } = useToast();
  const [form, setForm] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const items = data?.items ?? [];

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      const response = await api.delete(`/admin/events/${deleting.id}`);
      showToast(response.message);
      setDeleting(null);
      reload();
    } catch (err) {
      setDeleting(null);
      showToast(errorMessage(err), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ptStack">
      <PortalCard
        title="School calendar & events"
        subtitle="Holidays, examinations, meetings and term dates shown in the portals"
        action={
          <button type="button" className="ptBtn ptBtn--primary ptBtn--sm" onClick={() => setForm({ mode: "create" })}>
            <Plus size={15} aria-hidden="true" />
            Add event
          </button>
        }
        flush
      >
        {loading ? <LoadingState /> : null}
        {error ? <ErrorState message={errorMessage(error)} onRetry={reload} /> : null}
        {data && items.length === 0 ? (
          <EmptyState icon={Calendar} title="No calendar events yet">
            Add holidays, examination dates, meetings and other key dates so parents and teachers can plan ahead.
          </EmptyState>
        ) : null}
        {items.length > 0 ? (
          <div className="ptTableWrap">
            <table className="ptTable">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Type</th>
                  <th scope="col">Dates</th>
                  <th scope="col">Time & location</th>
                  <th scope="col">Audience</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.title}</strong>{item.description ? <span className="ptCellStack"><span>{item.description}</span></span> : null}</td>
                    <td><PortalBadge tone={item.type === "HOLIDAY" ? "info" : item.type === "EXAM" ? "warning" : "neutral"}>{label(item.type)}</PortalBadge></td>
                    <td>{formatDate(item.startDate)}{item.endDate && item.endDate !== item.startDate ? ` – ${formatDate(item.endDate)}` : ""}</td>
                    <td>{item.startTime || <span className="ptMuted">Time not set</span>}{item.location ? <span className="ptCellStack"><span>{item.location}</span></span> : null}</td>
                    <td>{label(item.audience)}</td>
                    <td>
                      <div className="ptTableActions">
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setForm({ mode: "edit", item })}>Edit</button>
                        <button type="button" className="ptBtn ptBtn--outline ptBtn--sm" onClick={() => setDeleting(item)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </PortalCard>

      {form ? (
        <EventFormDialog
          mode={form.mode}
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); showToast(message); reload(); }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete calendar event?"
          message={`“${deleting.title}” will be removed from the school calendar in all portals.`}
          confirmLabel="Delete event"
          busy={busy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </div>
  );
}

/* ------------------------------------------------------------ inbox */

function InboxList({ kind }) {
  const isEnquiry = kind === "enquiries";
  const path = isEnquiry ? "/admin/enquiries" : "/admin/contact-messages";
  const list = usePagedList(path, { initialFilters: { status: "" } });
  const { toast, showToast, clearToast } = useToast();
  const [busyId, setBusyId] = useState(null);
  const items = list.data?.items ?? [];

  async function updateStatus(item, status) {
    setBusyId(item.id);
    try {
      const response = await api.patch(`${path}/${item.id}`, { status });
      showToast(response.message);
      list.reload();
    } catch (err) {
      showToast(errorMessage(err), "danger");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="ptToolbar">
        <SearchField value={list.search} onChange={list.setSearch} placeholder={isEnquiry ? "Search by reference, parent, student or email" : "Search by reference, name, email or subject"} id={`inbox-search-${kind}`} />
        <FilterSelect id={`inbox-status-${kind}`} label="Filter by status" value={list.filters.status} onChange={(value) => list.setFilter("status", value)}>
          <option value="">All statuses</option>
          <option value="NEW">New</option>
          <option value="CONTACTED">Contacted</option>
          <option value="CLOSED">Closed</option>
        </FilterSelect>
      </div>
      {list.loading ? <LoadingState /> : null}
      {list.error ? <ErrorState message={errorMessage(list.error)} onRetry={list.reload} /> : null}
      {list.data && items.length === 0 ? (
        <EmptyState icon={Inbox} title={list.search || list.filters.status ? "Nothing matches your filters" : isEnquiry ? "No admission enquiries yet" : "No contact messages yet"}>
          {isEnquiry ? "Enquiries submitted through the public admissions form appear here." : "Messages sent through the public contact form appear here."}
        </EmptyState>
      ) : null}
      {items.length > 0 ? (
        <ul className="ptInboxList">
          {items.map((item) => (
            <li key={item.id} className="ptInboxItem">
              <div className="ptInboxHead">
                <div>
                  <span className="ptMono">{item.reference}</span>
                  <PortalBadge tone={item.status === "NEW" ? "warning" : item.status === "CONTACTED" ? "info" : "neutral"}>{label(item.status)}</PortalBadge>
                </div>
                <span className="ptMuted">{formatDateTime(item.createdAt)}</span>
              </div>
              <h3>{isEnquiry ? `${item.parentName} · ${item.studentName}` : `${item.name} · ${item.subject}`}</h3>
              <p className="ptInboxContact">
                {item.email || "No email"}{item.phone ? ` · ${item.phone}` : ""}{isEnquiry ? ` · Desired class: ${item.desiredClass}` : ""}
              </p>
              <p className="ptBodyText">{item.message}</p>
              <div className="ptInboxFoot">
                <div className="ptFilterField">
                  <label htmlFor={`inbox-item-${kind}-${item.id}`} className="sr-only">Status for {item.reference}</label>
                  <select id={`inbox-item-${kind}-${item.id}`} value={item.status} disabled={busyId === item.id} onChange={(event) => updateStatus(item, event.target.value)}>
                    <option value="NEW">New</option>
                    <option value="CONTACTED">Contacted</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
                {item.email ? (
                  <a className="ptBtn ptBtn--outline ptBtn--sm" href={`mailto:${item.email}?subject=${encodeURIComponent(isEnquiry ? `Re: Admissions enquiry ${item.reference}` : `Re: ${item.subject} (${item.reference})`)}`}>
                    Reply by email
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {list.data ? (
        <Pagination page={list.data.pagination.page} totalPages={list.data.pagination.totalPages} total={list.data.pagination.total} pageSize={list.data.pagination.pageSize} onChange={list.setPage} />
      ) : null}
      <Toast toast={toast} onClose={clearToast} />
    </>
  );
}

export function InboxSection() {
  const [tab, setTab] = useState("enquiries");
  return (
    <PortalCard title="Admissions inbox" subtitle="Enquiries and messages sent from the public website">
      <div className="ptTabBar" role="tablist" aria-label="Inbox type">
        <button type="button" role="tab" aria-selected={tab === "enquiries"} className={`ptTabBtn ${tab === "enquiries" ? "is-active" : ""}`} onClick={() => setTab("enquiries")}>
          Admissions enquiries
        </button>
        <button type="button" role="tab" aria-selected={tab === "messages"} className={`ptTabBtn ${tab === "messages" ? "is-active" : ""}`} onClick={() => setTab("messages")}>
          Contact messages
        </button>
      </div>
      <InboxList key={tab} kind={tab} />
    </PortalCard>
  );
}
