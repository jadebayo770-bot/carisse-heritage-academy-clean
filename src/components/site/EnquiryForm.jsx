import { useEffect, useRef, useState } from "react";
import Link from "@/components/ui/AppLink";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { classOptions } from "@/data/site";
import { validateEnquiry } from "@/lib/validation";
import { api, errorMessage } from "@/lib/api";

const EMPTY_FORM = {
  parentName: "",
  email: "",
  phone: "",
  studentName: "",
  desiredClass: "",
  message: "",
  website: "",
};
const FIELD_ORDER = ["parentName", "email", "phone", "studentName", "desiredClass", "message"];
const FIELD_IDS = {
  parentName: "enquiry-parent-name",
  email: "enquiry-email",
  phone: "enquiry-phone",
  studentName: "enquiry-student-name",
  desiredClass: "enquiry-class",
  message: "enquiry-message",
};

export default function EnquiryForm() {
  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const confirmationRef = useRef(null);

  useEffect(() => {
    if (success && confirmationRef.current) confirmationRef.current.focus();
  }, [success]);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
    if (formError) setFormError("");
  }

  function focusFirstError(nextErrors) {
    const firstKey = FIELD_ORDER.find((key) => nextErrors[key]);
    if (!firstKey) return;
    const field = document.getElementById(FIELD_IDS[firstKey]);
    if (field) {
      field.focus();
      field.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setFormError("");
    const result = validateEnquiry(values);
    if (!result.ok) {
      setErrors(result.errors);
      focusFirstError(result.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const response = await api.post("/public/enquiries", { ...result.data, website: values.website });
      setSuccess({
        reference: response.reference,
        message:
          "Thank you. Your enquiry has been sent to the school office. The admissions team will reply using the contact details you provided.",
      });
      setValues(EMPTY_FORM);
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length > 0) {
        setErrors(error.fields);
        focusFirstError(error.fields);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="enquirySuccess" ref={confirmationRef} tabIndex={-1} role="status" aria-live="polite">
        <span className="successIcon" aria-hidden="true">
          <CheckCircle2 size={34} />
        </span>
        <p className="eyebrow">Enquiry received</p>
        <h3>Thank you for reaching out.</h3>
        <p className="successMessage">{success.message}</p>
        <p className="successReference">
          Your reference: <strong>{success.reference}</strong>
        </p>
        <div className="successNotice">
          <ShieldCheck size={18} aria-hidden="true" />
          <p>
            This is an admissions <strong>enquiry</strong>, not an official application. Please quote your reference if
            you contact the school office about this enquiry.
          </p>
        </div>
        <div className="successActions">
          <button type="button" className="btn btn--navy" onClick={() => setSuccess(null)}>
            Submit another enquiry
          </button>
          <Link href="/admissions#process" className="btn btn--text">
            Read about the next steps
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className="enquiryForm" onSubmit={handleSubmit} noValidate aria-label="Admissions enquiry form">
      <div className="formIntro">
        <p className="eyebrow">Admissions enquiry</p>
        <h3>Tell us a little about your child.</h3>
        <p>
          Fields marked with <span aria-hidden="true">*</span> are required. Your enquiry is sent securely to the school
          office.
        </p>
      </div>

      {formError ? (
        <div className="formAlert" role="alert">
          {formError}
        </div>
      ) : null}

      <div className="formRow">
        <div className="formField">
          <label htmlFor="enquiry-parent-name">
            Parent / guardian name <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="enquiry-parent-name"
            name="parentName"
            type="text"
            autoComplete="name"
            value={values.parentName}
            onChange={handleChange}
            placeholder="e.g. Amina Bello"
            required
            maxLength={120}
            aria-invalid={Boolean(errors.parentName)}
            aria-describedby={errors.parentName ? "enquiry-parent-name-error" : undefined}
          />
          {errors.parentName ? (
            <p className="fieldError" id="enquiry-parent-name-error">{errors.parentName}</p>
          ) : null}
        </div>

        <div className="formField">
          <label htmlFor="enquiry-phone">
            Phone number <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="enquiry-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={values.phone}
            onChange={handleChange}
            placeholder="e.g. +234 800 000 0000"
            required
            maxLength={30}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "enquiry-phone-error" : undefined}
          />
          {errors.phone ? (
            <p className="fieldError" id="enquiry-phone-error">{errors.phone}</p>
          ) : null}
        </div>
      </div>

      <div className="formField">
        <label htmlFor="enquiry-email">
          Email address <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="enquiry-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={handleChange}
          placeholder="name@example.com"
          required
          maxLength={160}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "enquiry-email-error" : undefined}
        />
        {errors.email ? (
          <p className="fieldError" id="enquiry-email-error">{errors.email}</p>
        ) : null}
      </div>

      <div className="formRow">
        <div className="formField">
          <label htmlFor="enquiry-student-name">
            Prospective student&apos;s name <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="enquiry-student-name"
            name="studentName"
            type="text"
            value={values.studentName}
            onChange={handleChange}
            placeholder="Child's full name"
            required
            maxLength={120}
            aria-invalid={Boolean(errors.studentName)}
            aria-describedby={errors.studentName ? "enquiry-student-name-error" : undefined}
          />
          {errors.studentName ? (
            <p className="fieldError" id="enquiry-student-name-error">{errors.studentName}</p>
          ) : null}
        </div>

        <div className="formField">
          <label htmlFor="enquiry-class">
            Desired class <span className="req" aria-hidden="true">*</span>
          </label>
          <div className="selectWrap">
            <select
              id="enquiry-class"
              name="desiredClass"
              value={values.desiredClass}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.desiredClass)}
              aria-describedby={errors.desiredClass ? "enquiry-class-error" : undefined}
            >
              <option value="">Select a class</option>
              {classOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </div>
          {errors.desiredClass ? (
            <p className="fieldError" id="enquiry-class-error">{errors.desiredClass}</p>
          ) : null}
        </div>
      </div>

      <div className="formField">
        <label htmlFor="enquiry-message">
          Your enquiry <span className="req" aria-hidden="true">*</span>
        </label>
        <textarea
          id="enquiry-message"
          name="message"
          rows={4}
          value={values.message}
          onChange={handleChange}
          placeholder="Tell us what you would like to know, and anything that would help the Admissions Office respond well."
          required
          maxLength={2000}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "enquiry-message-error" : undefined}
        />
        {errors.message ? (
          <p className="fieldError" id="enquiry-message-error">{errors.message}</p>
        ) : null}
      </div>

      <div className="hpField" aria-hidden="true">
        <label htmlFor="enquiry-website">Website</label>
        <input
          id="enquiry-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={handleChange}
        />
      </div>

      <div className="formActions">
        <button type="submit" className="btn btn--gold" disabled={submitting}>
          {submitting ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Sending enquiry…
            </>
          ) : (
            <>
              Send admissions enquiry
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>
        <p className="formFootnote">
          Submitting this form is an enquiry only. It is not an official application and does not reserve a place.
        </p>
      </div>
    </form>
  );
}
