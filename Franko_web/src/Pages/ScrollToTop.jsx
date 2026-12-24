// ScrollToTop.jsx — centralized scroll-to-top for every route (mounted once in App.jsx).
//
// Behaviour:
// - PUSH/REPLACE navigation to a NEW pathname  -> instantly scroll to top.
//   The app scrolls inside #root (see utils/scrollTo.js), so the real
//   scroller is scrolled; window.scrollTo is also called (harmless no-op
//   while #root scrolls, correct if the window ever becomes the scroller).
// - Same-page updates (search text, filters, pagination, hash only) ->
//   pathname is unchanged, so scroll position is left alone.
// - POP (browser back/forward) -> scroll position is preserved/restored
//   (native scroll restoration is disabled below so it never fights #root),
//   and returning from a product detail to a listing likewise preserves
//   position so listing hooks can restore the exact spot (see scrollTo util).
// - Locations with a hash (in-page anchors) are never forced to the top.
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import {
  getPreviousPath,
  getScroller,
  isNewPageNavigation,
  recordRouteChange,
  scrollToY,
} from "../utils/scrollTo";

export default function ScrollToTop({ selector } = {}) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const previousPathnameRef = useRef(null);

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

    // Only a genuine page change (new pathname) may scroll to the top.
    // Search/filter/pagination/hash-only updates keep the current position.
    const isNewPage = isNewPageNavigation(
      previousPathnameRef.current,
      location.pathname
    );
    previousPathnameRef.current = location.pathname;
    if (!isNewPage) return;

    if (shouldPreserve || location.hash) return;

    if (selector) {
      const el = document.querySelector(selector);
      if (el) el.scrollTop = 0;
      return;
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    if (getScroller()) scrollToY(0, "instant");
  }, [location.pathname, location.search, location.hash, navigationType, selector]);

  return null;
}
