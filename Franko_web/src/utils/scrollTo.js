/**
 * The app layout scrolls inside #root (height: 100vh; overflow-y: auto), so
 * `window.scrollTo` is a no-op on every page. These helpers route scroll
 * requests to the element that actually scrolls (falling back to the window
 * if the document itself is the scroller).
 */

/** Returns the live scroll container: #root when it scrolls, else window. */
export function getScroller() {
  const root = document.getElementById("root");
  if (root && root.scrollHeight > root.clientHeight) return root;
  return typeof window !== "undefined" ? window : null;
}

/** Scroll the app's real scroller to an absolute Y position. */
export function scrollToY(top, behavior = "smooth") {
  const scroller = getScroller();
  const y = Math.max(0, top);
  if (!scroller) return;
  if (scroller === window) window.scrollTo?.({ top: y, behavior });
  else scroller.scrollTo({ top: y, behavior });
}

/** Current scroll offset of the real scroller (0 when nothing has scrolled). */
export function readScrollTop() {
  const scroller = getScroller();
  return scroller === window ? window.pageYOffset || 0 : scroller.scrollTop;
}

/** Viewport-relative position of `node`, rebased onto the real scroller. */
export function elementTop(node, offset = 84) {
  if (!node) return 0;
  const scroller = getScroller();
  const base = scroller && scroller !== window ? scroller.scrollTop : window.pageYOffset || 0;
  return Math.max(0, node.getBoundingClientRect().top + base - offset);
}
