import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";

export default function StaggeredMenu({
  items = [],
  pathname,
  onNavigate,
  logoUrl = "/assets/logo.svg",
  colors = ["#173d59", "#45b9ff"],
  accentColor = "#1478ad"
}) {
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const layersRef = useRef(null);
  const toggleRef = useRef(null);
  const textRef = useRef(null);
  const horizontalRef = useRef(null);
  const verticalRef = useRef(null);
  const timelineRef = useRef(null);
  const openRef = useRef(false);
  const reducedMotionRef = useRef(false);
  const [open, setOpen] = useState(false);

  const layers = () => Array.from(layersRef.current?.querySelectorAll(".sm-prelayer") || []);
  const labels = () => Array.from(panelRef.current?.querySelectorAll(".sm-item-label") || []);
  const links = () => Array.from(panelRef.current?.querySelectorAll(".sm-item-link") || []);

  useLayoutEffect(() => {
    reducedMotionRef.current = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;
    const context = gsap.context(() => {
      gsap.set([panelRef.current, ...layers()], { xPercent: 105 });
      gsap.set(labels(), { yPercent: 130, rotate: 8, transformOrigin: "50% 100%" });
      gsap.set(links(), { "--sm-number-opacity": 0 });
      gsap.set(textRef.current, { yPercent: 0 });
      gsap.set(horizontalRef.current, { rotate: 0 });
      gsap.set(verticalRef.current, { rotate: 90 });
    }, rootRef);
    return () => {
      timelineRef.current?.kill();
      gsap.killTweensOf([panelRef.current, ...layers(), ...labels(), ...links(), textRef.current, horizontalRef.current, verticalRef.current]);
      context.revert();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" && openRef.current) closeMenu();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("menu-is-open", open);
    return () => document.body.classList.remove("menu-is-open");
  }, [open]);

  useEffect(() => {
    if (openRef.current) closeMenu();
  }, [pathname]);

  function openMenu() {
    timelineRef.current?.kill();
    openRef.current = true;
    setOpen(true);

    const layerElements = layers();
    const itemLabels = labels();
    const itemLinks = links();
    gsap.killTweensOf([panelRef.current, ...layerElements, ...itemLabels, ...itemLinks, textRef.current, horizontalRef.current, verticalRef.current]);
    if (reducedMotionRef.current) {
      gsap.set([panelRef.current, ...layerElements], { xPercent: 0 });
      gsap.set(itemLabels, { yPercent: 0, rotate: 0 });
      gsap.set(itemLinks, { "--sm-number-opacity": 1 });
      gsap.set(textRef.current, { yPercent: -50 });
      gsap.set([horizontalRef.current, verticalRef.current], { rotate: -45 });
      return;
    }
    gsap.set([panelRef.current, ...layerElements], { xPercent: 105 });
    gsap.set(itemLabels, { yPercent: 130, rotate: 8 });
    gsap.set(itemLinks, { "--sm-number-opacity": 0 });

    const timeline = gsap.timeline();
    layerElements.forEach((layer, index) => {
      timeline.to(layer, { xPercent: 0, duration: 0.52, ease: "power4.out" }, index * 0.07);
    });
    const panelStart = Math.max(0.08, (layerElements.length - 1) * 0.07 + 0.08);
    timeline
      .to(panelRef.current, { xPercent: 0, duration: 0.68, ease: "power4.out" }, panelStart)
      .to(itemLabels, {
        yPercent: 0,
        rotate: 0,
        duration: 0.9,
        ease: "power4.out",
        stagger: 0.09
      }, panelStart + 0.12)
      .to(itemLinks, {
        "--sm-number-opacity": 1,
        duration: 0.45,
        stagger: 0.07,
        ease: "power2.out"
      }, panelStart + 0.2);
    timelineRef.current = timeline;

    gsap.to(textRef.current, { yPercent: -50, duration: 0.55, ease: "power4.out" });
    gsap.to(horizontalRef.current, { rotate: 45, duration: 0.48, ease: "power4.out" });
    gsap.to(verticalRef.current, { rotate: -45, duration: 0.48, ease: "power4.out" });
  }

  function closeMenu() {
    timelineRef.current?.kill();
    openRef.current = false;
    setOpen(false);
    const animatedElements = [...layers(), panelRef.current, ...labels(), ...links(), textRef.current, horizontalRef.current, verticalRef.current];
    gsap.killTweensOf(animatedElements);
    if (reducedMotionRef.current) {
      gsap.set([...layers(), panelRef.current], { xPercent: 105 });
      gsap.set(textRef.current, { yPercent: 0 });
      gsap.set(horizontalRef.current, { rotate: 0 });
      gsap.set(verticalRef.current, { rotate: 90 });
      return;
    }
    gsap.to([...layers(), panelRef.current], {
      xPercent: 105,
      duration: 0.34,
      ease: "power3.in",
      overwrite: true
    });
    gsap.to(textRef.current, { yPercent: 0, duration: 0.4, ease: "power3.inOut" });
    gsap.to(horizontalRef.current, { rotate: 0, duration: 0.35, ease: "power3.inOut" });
    gsap.to(verticalRef.current, { rotate: 90, duration: 0.35, ease: "power3.inOut" });
  }

  function toggleMenu() {
    if (openRef.current) closeMenu();
    else openMenu();
  }

  function handleNavigation(event, href) {
    if (href.startsWith("/")) {
      event.preventDefault();
      closeMenu();
      onNavigate(href);
    }
  }

  return (
    <nav
      className={`staggered-menu ${open ? "is-open" : ""}`}
      ref={rootRef}
      aria-label="Main navigation"
      style={{ "--sm-accent": accentColor }}
    >
      <div className="sm-topbar">
        <a href="/" className="sm-brand" onClick={(event) => handleNavigation(event, "/")}>
          <img src={logoUrl} alt="" aria-hidden="true" />
          <span>GUANGHE ZASHE</span>
        </a>
        <button
          className="sm-toggle"
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls="staggered-menu-panel"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={toggleMenu}
        >
          <span className="sm-toggle-window" aria-hidden="true">
            <span className="sm-toggle-text" ref={textRef}>
              <span>MENU</span>
              <span>CLOSE</span>
            </span>
          </span>
          <span className="sm-toggle-icon" aria-hidden="true">
            <span ref={horizontalRef} />
            <span ref={verticalRef} />
          </span>
        </button>
      </div>

      <button className="sm-backdrop" type="button" aria-label="Close menu" tabIndex={open ? 0 : -1} onClick={closeMenu} />

      <div className="sm-prelayers" ref={layersRef} aria-hidden="true">
        {colors.slice(0, 3).map((color) => <span className="sm-prelayer" style={{ background: color }} key={color} />)}
      </div>

      <aside className="sm-panel" id="staggered-menu-panel" ref={panelRef} aria-hidden={!open}>
        <p className="sm-panel-kicker">NAVIGATION</p>
        <ul className="sm-panel-list">
          {items.map((item, index) => (
            <li className="sm-item-wrap" key={item.href}>
              <a
                href={item.href}
                className={`sm-item-link ${pathname === item.href ? "active" : ""}`}
                aria-label={item.ariaLabel || item.label}
                style={{ "--sm-index": `"${String(index + 1).padStart(2, "0")}"` }}
                onClick={(event) => handleNavigation(event, item.href)}
              >
                <span className="sm-item-label">{item.label}</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="sm-panel-footer">
          <span>GUANGHE ZASHE</span>
          <a href="mailto:hello@guanghe-studio.com">hello@guanghe-studio.com</a>
        </div>
      </aside>
    </nav>
  );
}
