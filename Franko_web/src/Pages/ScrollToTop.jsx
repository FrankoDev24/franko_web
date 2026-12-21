// ScrollToTop.jsx
import { useEffect, useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import {
  getPreviousPath,
  getScroller,
  recordRouteChange,
  scrollToY,
} from "../utils/scrollTo";

export default function ScrollToTop({ selector } = {}) {
  const location = useLocation();
  const navigationType = useNavigationType();

  // Disable native scroll restoration so the browser never fights #root.
  useEffect(() => {
    if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  useLayoutEffect(() => {
    const prevPath = getPreviousPath();
    const isProductReturn =
      prevPath.startsWith("/product/") && !location.pathname.startsWith("/product/");
    const shouldPreserve = navigationType === "POP" || isProductReturn;

    // Update route history after checking previous path (children already read
    // the previous path synchronously during render before this effect runs).
    recordRouteChange(location.pathname);

    if (shouldPreserve || location.hash) return;

    if (selector) {
      const el = document.querySelector(selector);
      if (el) el.scrollTop = 0;
      return;
    }

    const scroller = getScroller();
    if (!scroller) return;
    scrollToY(0, "auto");
  }, [location.pathname, location.search, location.hash, navigationType, selector]);

  return null;
}
