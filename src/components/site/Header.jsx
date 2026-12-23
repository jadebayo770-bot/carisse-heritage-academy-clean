import { useCallback, useEffect, useState } from "react";
import Link from "@/components/ui/AppLink";
import { useLocation } from "react-router-dom";
import { ArrowUpRight, ChevronDown, MapPin, Menu, X } from "lucide-react";
import Logo from "./Logo";
import { mainNav, school } from "@/data/site";

function isActivePath(pathname, href) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Header() {
  const { pathname } = useLocation();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileGroup, setMobileGroup] = useState(null);

  const closeAll = useCallback(() => {
    setOpenMenu(null);
    setMobileOpen(false);
    setMobileGroup(null);
  }, []);

  useEffect(() => {
    closeAll();
  }, [pathname, closeAll]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 28);

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeAll();
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeAll]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <>
      <header className={`siteHeader ${scrolled ? "is-scrolled" : ""}`}>
        <div className="utilityBar">
          <div className="container utilityInner">
            <p className="utilityLocation">
              <MapPin size={13} aria-hidden="true" />
              <span>{school.location}</span>
            </p>

            <div className="utilityLinks" aria-label="School portals">
              <Link href="/portal/login">Parent Portal</Link>
              <span aria-hidden="true">·</span>
              <Link href="/teacher/login">Teacher Portal</Link>
              <span aria-hidden="true">·</span>
              <Link href="/admin/login">Admin Portal</Link>
            </div>
          </div>
        </div>

        <div className="navBar">
          <div className="container navInner">
            <Logo />

            <nav className="desktopNav" aria-label="Primary navigation">
              <ul className="navList">
                {mainNav.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  const hasChildren = Boolean(item.children?.length);
                  const expanded = openMenu === item.label;

                  return (
                    <li
                      key={item.label}
                      className={`navItem ${hasChildren ? "hasDropdown" : ""}`}
                      onMouseEnter={() =>
                        hasChildren && setOpenMenu(item.label)
                      }
                      onMouseLeave={() =>
                        hasChildren && setOpenMenu(null)
                      }
                      onBlur={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                          setOpenMenu(null);
                        }
                      }}
                    >
                      <div className="navLinkRow">
                        <Link
                          href={item.href}
                          className={`navLink ${active ? "is-active" : ""}`}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setOpenMenu(null)}
                        >
                          {item.label}
                        </Link>

                        {hasChildren && (
                          <button
                            type="button"
                            className={`navCaret ${expanded ? "is-open" : ""}`}
                            aria-expanded={expanded}
                            aria-label={`${expanded ? "Close" : "Open"} ${item.label} menu`}
                            onClick={() =>
                              setOpenMenu(expanded ? null : item.label)
                            }
                          >
                            <ChevronDown size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {hasChildren && expanded && (
                        <div className="dropdown">
                          <div className="dropdownPanel">
                            <p className="dropdownLabel">{item.label}</p>

                            {item.children.map((child) => (
                              <Link
                                key={child.href}
                                href={child.href}
                                className="dropdownLink"
                                onClick={() => setOpenMenu(null)}
                              >
                                <span className="dropdownLinkTitle">
                                  {child.label}
                                </span>

                                {child.description && (
                                  <span className="dropdownLinkText">
                                    {child.description}
                                  </span>
                                )}
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="navActions">
              <Link
                href="/portal/login"
                className="btn btn--gold btn--sm navPortalBtn"
              >
                Parent Portal
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>

              <button
                type="button"
                className="menuButton"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                aria-controls="mobile-navigation"
                onClick={() => setMobileOpen(true)}
              >
                <Menu size={24} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div
        id="mobile-navigation"
        className={`mobilePanel ${mobileOpen ? "is-open" : ""}`}
        aria-hidden={!mobileOpen}
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
      >
        <div className="mobilePanelTop">
          <Logo variant="light" />

          <button
            type="button"
            className="menuButton menuButton--close"
            aria-label="Close navigation menu"
            onClick={closeAll}
          >
            <X size={26} aria-hidden="true" />
          </button>
        </div>

        <nav className="mobileNav" aria-label="Mobile navigation">
          <ul>
            {mainNav.map((item) => {
              const hasChildren = Boolean(item.children?.length);
              const groupOpen = mobileGroup === item.label;

              return (
                <li key={item.label} className="mobileNavItem">
                  <div className="mobileNavRow">
                    <Link
                      href={item.href}
                      className={`mobileNavLink ${
                        isActivePath(pathname, item.href) ? "is-active" : ""
                      }`}
                      onClick={closeAll}
                    >
                      {item.label}
                    </Link>

                    {hasChildren && (
                      <button
                        type="button"
                        className={`mobileGroupToggle ${
                          groupOpen ? "is-open" : ""
                        }`}
                        aria-expanded={groupOpen}
                        aria-label={`${groupOpen ? "Close" : "Open"} ${item.label} links`}
                        onClick={() =>
                          setMobileGroup(groupOpen ? null : item.label)
                        }
                      >
                        <ChevronDown size={18} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {hasChildren && groupOpen && (
                    <div className="mobileSub">
                      {item.children.map((child) => (
                        <Link
                          key={child.href}
                          href={child.href}
                          onClick={closeAll}
                        >
                          {child.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mobilePanelFoot">
          <Link
            href="/portal/login"
            className="btn btn--gold btn--full"
            onClick={closeAll}
          >
            Parent Portal
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>

          <div className="mobilePortalLinks">
            <Link href="/teacher/login" onClick={closeAll}>
              Teacher Portal
            </Link>

            <Link href="/admin/login" onClick={closeAll}>
              Admin Portal
            </Link>
          </div>

          <p className="mobileAddress">{school.address}</p>
        </div>
      </div>
    </>
  );
}