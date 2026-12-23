import { Link as RouterLink } from "react-router-dom";

/**
 * Thin wrapper around React Router's Link.
 * Pages use `href` for links, so this maps it to React Router's `to` prop.
 */
export default function AppLink({ href, to, children, ...rest }) {
  return (
    <RouterLink to={href ?? to ?? "/"} {...rest}>
      {children}
    </RouterLink>
  );
}
