/**
 * The app layout scrolls inside #root (height: 100vh; overflow-y: auto), so
 * `window.scrollTo` is a no-op on every page. These helpers route scroll
 * requests to the element that actually scrolls (falling back to the window
 * if the document itself is the scroller).
 */

/** Returns the live scroll container: #root when it scrolls, else window. */
export function getScroller() {
  if (typeof document !== "undefined") {
    const root = document.getElementById("root");
    if (root) {
      try {
        const overflowY = getComputedStyle(root).overflowY;
        if (/(auto|scroll|overlay)/.test(overflowY)) return root;
      } catch {
        /* ignore style lookup issues */
      }
      if (root.scrollHeight > root.clientHeight) return root;
    }
  }
  return typeof window !== "undefined" ? window : null;
}

/** Scroll the app's real scroller to an absolute Y position. */
export function scrollToY(top, behavior = "smooth") {
  const scroller = getScroller();
  const y = Math.max(0, Number(top) || 0);
  if (!scroller) return;
  if (scroller === window) window.scrollTo?.({ top: y, behavior });
  else scroller.scrollTo({ top: y, behavior });
}

/** Current scroll offset of the real scroller (0 when nothing has scrolled). */
export function readScrollTop() {
  const scroller = getScroller();
  if (!scroller) return 0;
  return scroller === window ? window.pageYOffset || 0 : scroller.scrollTop;
}

/** Viewport-relative position of `node`, rebased onto the real scroller. */
export function elementTop(node, offset = 84) {
  if (!node) return 0;
  const scroller = getScroller();
  const base =
    scroller && scroller !== window
      ? scroller.scrollTop
      : window.pageYOffset || 0;
  return Math.max(0, node.getBoundingClientRect().top + base - offset);
}

const PREV_PATH_KEY = "franko:prevPath";

/** Pathname active immediately before the current route (read synchronously on mount). */
export function getPreviousPath() {
  if (typeof window === "undefined") return "";
  if (typeof window.__FRANKO_PREV_PATH__ === "string") {
    return window.__FRANKO_PREV_PATH__;
  }
  try {
    return sessionStorage.getItem(PREV_PATH_KEY) || "";
  } catch {
    return "";
  }
}

/**
 * Whether a route change is a navigation to a NEW page (pathname changed)
 * as opposed to a same-page update (search text, filters, pagination or
 * hash changes only). Central scroll-to-top should only fire for the former.
 */
export function isNewPageNavigation(previousPathname, pathname) {
  return previousPathname !== pathname;
}

/** Record the latest route transition so listing hooks know if we returned from /product/. */
export function recordRouteChange(pathname) {
  if (typeof window === "undefined") return;
  const current = window.__FRANKO_CURR_PATH__ || "";
  if (current && current !== pathname) {
    window.__FRANKO_PREV_PATH__ = current;
    try {
      sessionStorage.setItem(PREV_PATH_KEY, current);
    } catch {
      /* ignore */
    }
  }
  window.__FRANKO_CURR_PATH__ = pathname;
}
