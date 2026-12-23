import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { validateContact } from "@/lib/validation";
import { api, errorMessage } from "@/lib/api";

const EMPTY_FORM = { name: "", email: "", subject: "", message: "", website: "" };
const FIELD_ORDER = ["name", "email", "subject", "message"];
const FIELD_IDS = {
  name: "contact-name",
  email: "contact-email",
  subject: "contact-subject",
  message: "contact-message",
};

export default function ContactForm() {
  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (success && panelRef.current) panelRef.current.focus();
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
    const result = validateContact(values);
    if (!result.ok) {
      setErrors(result.errors);
      focusFirstError(result.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const response = await api.post("/public/contact-messages", { ...result.data, website: values.website });
      setSuccess({
        reference: response.reference,
        message:
          "Thank you. Your message has been sent to the school office. The team will reply using the email address you provided.",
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
      <div className="enquirySuccess" ref={panelRef} tabIndex={-1} role="status" aria-live="polite">
        <span className="successIcon" aria-hidden="true">
          <CheckCircle2 size={34} />
        </span>
        <p className="eyebrow">Message received</p>
        <h3>Thank you for getting in touch.</h3>
        <p className="successMessage">{success.message}</p>
        <p className="successReference">
          Your reference: <strong>{success.reference}</strong>
        </p>
        <div className="successActions">
          <button type="button" className="btn btn--navy" onClick={() => setSuccess(null)}>
            Send another message
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="enquiryForm contactForm" onSubmit={handleSubmit} noValidate aria-label="Contact form">
      <div className="formIntro">
        <p className="eyebrow">Send a message</p>
        <h3>How can we help?</h3>
        <p>For admissions questions, please use the admissions enquiry form. Your message is sent securely to the school office.</p>
      </div>

      {formError ? (
        <div className="formAlert" role="alert">
          {formError}
        </div>
      ) : null}

      <div className="formRow">
        <div className="formField">
          <label htmlFor="contact-name">
            Full name <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            value={values.name}
            onChange={handleChange}
            placeholder="Your full name"
            required
            maxLength={120}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "contact-name-error" : undefined}
          />
          {errors.name ? <p className="fieldError" id="contact-name-error">{errors.name}</p> : null}
        </div>
        <div className="formField">
          <label htmlFor="contact-email">
            Email address <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="contact-email"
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
            aria-describedby={errors.email ? "contact-email-error" : undefined}
          />
          {errors.email ? <p className="fieldError" id="contact-email-error">{errors.email}</p> : null}
        </div>
      </div>

      <div className="formField">
        <label htmlFor="contact-subject">
          Subject <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="contact-subject"
          name="subject"
          type="text"
          value={values.subject}
          onChange={handleChange}
          placeholder="What is your message about?"
          required
          maxLength={160}
          aria-invalid={Boolean(errors.subject)}
          aria-describedby={errors.subject ? "contact-subject-error" : undefined}
        />
        {errors.subject ? <p className="fieldError" id="contact-subject-error">{errors.subject}</p> : null}
      </div>

      <div className="formField">
        <label htmlFor="contact-message">
          Message <span className="req" aria-hidden="true">*</span>
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          value={values.message}
          onChange={handleChange}
          placeholder="Write your message here."
          required
          maxLength={2000}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
        />
        {errors.message ? <p className="fieldError" id="contact-message-error">{errors.message}</p> : null}
      </div>

      <div className="hpField" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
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
              Sending message…
            </>
          ) : (
            <>
              Send message
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>
        <p className="formFootnote">Please do not include sensitive personal documents in this form.</p>
      </div>
    </form>
  );
}
