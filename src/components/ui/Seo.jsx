import { useEffect } from "react";
import { schoolConfig } from "@/config/school";

const SITE_NAME = schoolConfig.name;
const DEFAULT_TITLE = `${SITE_NAME} | ${schoolConfig.location.split(",").slice(-2).join(", ").trim()}`;

function setMetaDescription(description) {
  if (!description) return;
  let tag = document.querySelector('meta[name="description"]');
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", "description");
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", description);
}

/**
 * Updates the browser tab title and meta description for each route.
 */
export default function Seo({ title, description }) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
    setMetaDescription(description);
  }, [title, description]);

  return null;
}
