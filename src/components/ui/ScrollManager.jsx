import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * Scrolls to the top on page changes and to the matching section when a link
 * includes a hash, for example /about#leadership.
 */
export default function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      let tries = 0;
      let timer;

      const scrollToTarget = () => {
        const target = document.getElementById(id);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
        if (tries < 8) {
          tries += 1;
          timer = window.setTimeout(scrollToTarget, 50);
        }
      };

      timer = window.setTimeout(scrollToTarget, 60);
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);

  return null;
}
