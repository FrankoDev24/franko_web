import { useCallback, useEffect, useRef, useState } from "react";
import { getScroller, readScrollTop, scrollToY } from "../utils/scrollTo";

/**
 * useIncrementalList — lazy product display: reveal the list in chunks of
 * `step` (default 12) as the customer scrolls (infinite scroll).
 *
 * The full (already fetched) list stays in memory; only `visibleCount` rows
 * are rendered, and an IntersectionObserver sentinel below the grid appends
 * the next chunk whenever the customer approaches the end. Nothing is fetched
 * twice and no page controls are rendered.
 *
 * Sentinel uses a *callback ref* so the observer (re)attaches the moment the
 * node mounts — a plain object ref misses the node when the grid appears in a
 * later commit than the first effect run, leaving the list stuck on chunk one.
 *
 * When `persistKey` is given (brand/category/showroom id), the chunk position
 * and scroll offset are kept in sessionStorage per key, so returning from a
 * product detail page lands the customer exactly where they left instead of
 * restarting at the first chunk. A key change (different brand/category in the
 * same component) adopts that key's saved state, or starts fresh at the top.
 *
 * @param {number} total          total number of items available
 * @param {number} step           items revealed per chunk (default 12)
 * @param {string} [persistKey]   stable identity of the list (e.g. brand id)
 * @returns {{ visibleCount: number, sentinelRef: (node: HTMLElement|null) => void,
 *             hasMore: boolean, reset: () => void }}
 */
const STORAGE_PREFIX = "franko:list:v1:";

function readSaved(storageKey) {
  if (!storageKey) return null;
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Number.isFinite(parsed.visibleCount) &&
      Number.isFinite(parsed.scrollTop)
    ) {
      return parsed;
    }
  } catch {
    /* private mode / quota exceeded — behave as a fresh list */
  }
  return null;
}

function writeSaved(storageKey, state) {
  if (!storageKey) return;
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function useIncrementalList(total, step = 12, persistKey) {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const storageKey = persistKey ? STORAGE_PREFIX + persistKey : null;

  const [initialSaved] = useState(() => readSaved(storageKey));
  const [visibleCount, setVisibleCount] = useState(
    () =>
      initialSaved && initialSaved.visibleCount > 0
        ? initialSaved.visibleCount
        : step
  );
  // Scroll position still owed to the customer: a saved offset (restore after
  // data renders), 0 (fresh list → jump to top), or null (nothing pending).
  const pendingScroll = useRef(initialSaved ? initialSaved.scrollTop : null);

  const countRef = useRef(visibleCount);

  // Adopt saved state when the key appears or changes (mount, or a different
  // brand/category inside the same component instance). A fresh key scrolls to
  // the top immediately — the old per-page scroll behavior.
  useEffect(() => {
    if (!storageKey) return undefined;
    const saved = readSaved(storageKey);
    pendingScroll.current = saved ? saved.scrollTop : 0;
    setVisibleCount(
      saved && saved.visibleCount > 0 ? saved.visibleCount : step
    );
    if (!saved) scrollToY(0, "auto");
    return undefined;
  }, [storageKey, step]);

  // Sentinel node (callback ref so the observer re-attaches on mount).
  const [sentinelNode, setSentinelNode] = useState(null);
  const sentinelRef = useCallback((node) => setSentinelNode(node), []);

  useEffect(() => {
    if (!sentinelNode || visibleCount >= safeTotal) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((current) => Math.min(safeTotal, current + step));
        }
      },
      // Start revealing the next chunk before the customer hits the very end.
      { root: null, rootMargin: "600px 0px", threshold: 0 }
    );
    observer.observe(sentinelNode);
    return () => observer.disconnect();
  }, [sentinelNode, visibleCount, safeTotal, step]);

  // Restore the saved scroll offset once the restored chunk has rendered.
  // Retries across frames until the content is tall enough (data may still be
  // loading or the skeleton may be showing), giving up after ~1.5s.
  useEffect(() => {
    if (!storageKey) return undefined;
    const target = pendingScroll.current;
    if (target == null || safeTotal <= 0) return undefined;
    let raf = 0;
    let frames = 0;
    const attempt = () => {
      frames += 1;
      const scroller = getScroller();
      const surface = scroller === window ? document.documentElement : scroller;
      const viewport =
        scroller === window ? window.innerHeight : scroller.clientHeight;
      const maxTop = Math.max(0, surface.scrollHeight - viewport);
      if (maxTop >= target - 1 || frames > 90) {
        scrollToY(target, "auto");
        pendingScroll.current = null;
        return;
      }
      raf = requestAnimationFrame(attempt);
    };
    raf = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(raf);
  }, [storageKey, safeTotal, visibleCount]);

  // Persist chunk + scroll position: on every chunk change and continuously
  // (throttled) while scrolling, so returning from a product page can restore.
  useEffect(() => {
    if (!storageKey) return undefined;
    const save = () =>
      writeSaved(storageKey, {
        visibleCount: countRef.current,
        scrollTop: readScrollTop(),
      });
    save();
    let timer = null;
    const onScroll = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        save();
      }, 200);
    };
    const scroller = getScroller();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      // Do not save here: on unmount the grid is already removed, so reading
      // scrollTop would persist 0 and lose the customer's position. The
      // throttled scroll saves above already captured it while the page lived.
      if (timer) clearTimeout(timer);
    };
  }, [storageKey, visibleCount]);

  // Start from the first chunk whenever the caller says so (filter/sort change).
  const reset = useCallback(() => {
    pendingScroll.current = null;
    setVisibleCount(step);
  }, [step]);

  // A shrinking list (filters) must never render more rows than exist.
  countRef.current = visibleCount;
  const clampedVisible = Math.min(visibleCount, safeTotal);

  return {
    visibleCount: clampedVisible,
    sentinelRef,
    hasMore: clampedVisible < safeTotal,
    reset,
  };
}

export default useIncrementalList;
