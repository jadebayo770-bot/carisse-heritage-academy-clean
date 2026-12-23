import Link from "@/components/ui/AppLink";
import { schoolConfig } from "@/config/school";

export function Crest({
  className = "",
  initials = schoolConfig.crestInitials,
}) {
  return (
    <svg
      viewBox="0 0 46 52"
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
    >
      <path
        d="M23 3.5 41.5 10v14.2c0 11.4-7.1 18.8-18.5 24.3C11.6 43 4.5 35.6 4.5 24.2V10L23 3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />

      <path
        d="M23 9v34"
        stroke="#D6A84F"
        strokeWidth="0.9"
        opacity="0.8"
      />

      <path
        d="M23 12.5v8M19.2 15.7h7.6"
        stroke="#D6A84F"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      <path
        d="M12 25.5c3.5-2.4 7.2-3.6 11-3.6s7.5 1.2 11 3.6"
        stroke="currentColor"
        strokeWidth="0.8"
        opacity="0.55"
      />

      <text
        x="23"
        y="37.4"
        textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="12.5"
        fontWeight="700"
        letterSpacing="0.6"
        fill="currentColor"
      >
        {initials}
      </text>
    </svg>
  );
}

export default function Logo({
  href = "/",
  variant = "light",
  subtitle = schoolConfig.subtitle,
  className = "",
}) {
  return (
    <Link
      href={href}
      className={`logo logo--${variant} ${className}`.trim()}
      aria-label={`${schoolConfig.name} — home`}
    >
      <Crest className="logoCrest" />

      <span className="logoWords">
        <span className="logoName">{schoolConfig.shortName}</span>
        <span className="logoSub">{subtitle}</span>
      </span>
    </Link>
  );
}