import { useState } from "react";
import { Check, Copy, Search } from "lucide-react";
import { Modal } from "../PortalControls";
import { api } from "@/lib/api";
import { useAsync, useDebouncedValue } from "@/lib/hooks";

export const STAGES = ["Creche", "Early Years", "Primary", "Secondary"];

export const GENDER_OPTIONS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
];

export const STUDENT_STATUSES = ["ACTIVE", "SUSPENDED", "TRANSFERRED", "WITHDRAWN", "GRADUATED"];
export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "POS", "CHEQUE", "ONLINE"];

/**
 * Paginated + searchable + filterable list backed by an admin API endpoint.
 * Filter changes reset to page 1. Returns the useAsync state plus helpers.
 */
export function usePagedList(path, { initialFilters = {}, pageSize } = {}) {
  const [page, setPageState] = useState(1);
  const [search, setSearchState] = useState("");
  const [filters, setFiltersState] = useState(initialFilters);
  const debounced = useDebouncedValue(search, 300);
  const filterKey = JSON.stringify(filters);
  const state = useAsync(
    (signal) => {
      const params = new URLSearchParams({ page: String(page) });
      if (pageSize) params.set("pageSize", String(pageSize));
      if (debounced.trim()) params.set("search", debounced.trim());
      for (const [key, value] of Object.entries(JSON.parse(filterKey))) {
        if (value !== "" && value != null) params.set(key, String(value));
      }
      return api.get(`${path}?${params.toString()}`, { signal });
    },
    [path, page, debounced, filterKey, pageSize],
  );
  return {
    ...state,
    page,
    setPage: setPageState,
    search,
    setSearch: (value) => {
      setSearchState(value);
      setPageState(1);
    },
    filters,
    setFilter: (name, value) => {
      setFiltersState((current) => ({ ...current, [name]: value }));
      setPageState(1);
    },
    resetFilters: () => {
      setFiltersState(initialFilters);
      setSearchState("");
      setPageState(1);
    },
  };
}

export function SearchField({ value, onChange, placeholder = "Search…", id = "admin-search", label = "Search" }) {
  return (
    <div className="ptSearchField">
      <Search size={16} aria-hidden="true" />
      <input id={id} type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={label} />
    </div>
  );
}

export function FilterSelect({ id, label, value, onChange, options, children }) {
  return (
    <div className="ptFilterField">
      <label htmlFor={id} className="sr-only">{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
        {children ?? options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

/** One-time display of a newly created account's temporary password. */
export function CredentialsDialog({ credentials, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!credentials) return null;
  const { title = "Account created", email, password, note } = credentials;
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nTemporary password: ${password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Modal
      title={title}
      subtitle="Share these sign-in details securely"
      onClose={onClose}
      size="sm"
      footer={
        <>
          {password ? (
            <button type="button" className="ptBtn ptBtn--outline" onClick={copy}>
              {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              {copied ? "Copied" : "Copy details"}
            </button>
          ) : null}
          <button type="button" className="ptBtn ptBtn--primary" onClick={onClose}>I have saved these details</button>
        </>
      }
    >
      <div className="ptStack">
        <dl className="ptDetailList">
          <div><dt>Email (username)</dt><dd>{email}</dd></div>
          {password ? <div><dt>Temporary password</dt><dd><span className="ptMono ptTempPassword">{password}</span></dd></div> : null}
        </dl>
        <p className="ptBodyText">
          {note || "The user must change this password at first sign-in. For security, the temporary password is shown only once and is not stored anywhere."}
        </p>
      </div>
    </Modal>
  );
}

/** Fetch options for select inputs: classes, teachers, subjects, terms. */
export function useOptionLists({ classes = false, teachers = false, subjects = false, sessions = false, parents = false } = {}) {
  const classesList = useAsync(
    (signal) => (classes ? api.get("/admin/classes", { signal }) : Promise.resolve(null)),
    [classes],
  );
  const teachersList = useAsync(
    (signal) => (teachers ? api.get("/admin/teachers?pageSize=100", { signal }) : Promise.resolve(null)),
    [teachers],
  );
  const subjectsList = useAsync(
    (signal) => (subjects ? api.get("/admin/academics/subjects", { signal }) : Promise.resolve(null)),
    [subjects],
  );
  const sessionsList = useAsync(
    (signal) => (sessions ? api.get("/admin/academics/sessions", { signal }) : Promise.resolve(null)),
    [sessions],
  );
  const parentsList = useAsync(
    (signal) => (parents ? api.get("/admin/parents?pageSize=100", { signal }) : Promise.resolve(null)),
    [parents],
  );
  const terms = (sessionsList.data?.items ?? []).flatMap((session) =>
    session.terms.map((term) => ({ ...term, sessionName: session.name, label: `${session.name} · ${term.name}` })),
  );
  return {
    classes: classesList.data?.items ?? [],
    teachers: teachersList.data?.items ?? [],
    subjects: subjectsList.data?.items ?? [],
    sessions: sessionsList.data?.items ?? [],
    terms,
    parents: parentsList.data?.items ?? [],
    loading: classesList.loading || teachersList.loading || subjectsList.loading || sessionsList.loading || parentsList.loading,
    reload: () => {
      classesList.reload();
      teachersList.reload();
      subjectsList.reload();
      sessionsList.reload();
      parentsList.reload();
    },
  };
}

export function classLabel(className, stage) {
  return stage ? `${className} · ${stage}` : className;
}
