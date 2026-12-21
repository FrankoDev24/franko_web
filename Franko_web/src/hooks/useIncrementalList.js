import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigationType } from "react-router-dom";
import {
  getPreviousPath,
  getScroller,
  readScrollTop,
  scrollToY,
} from "../utils/scrollTo";

/**
 * useIncrementalList — lazy product display (infinite scroll) with exact
 * scroll & chunk restoration when returning from a product details page.
 *
 * Works reliably on both mobile and desktop inside the app's `#root` scroll
 * container (`height: 100vh; overflow-y: auto`), using both an
 * IntersectionObserver sentinel and a passive scroll-distance fallback so
 * fast flick-scrolling never stalls.
 *
 * On Back/POP navigation (or returning directly from `/product/...`), the
 * saved `{ visibleCount, scrollTop }` is restored from sessionStorage without
 * being overwritten by 0 during mount/loading. Fresh forward navigations start
 * at chunk 1 (`step`) and scroll to the top.
 *
 * @param {number} total          total number of items available
 * @param {number} step           items revealed per chunk (default 12)
 * @param {string|null} persistKey stable identity of the list (e.g. `category:${id}`)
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
  const navigationType = useNavigationType();
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const storageKey = persistKey ? STORAGE_PREFIX + persistKey : null;

  // Read synchronously on initial render before ScrollToTop updates prevPath.
  const shouldRestoreOnMount =
    navigationType === "POP" || getPreviousPath().startsWith("/product/");
  const [initialSaved] = useState(() =>
    storageKey && shouldRestoreOnMount ? readSaved(storageKey) : null
  );

  const [visibleCount, setVisibleCount] = useState(() =>
    initialSaved && initialSaved.visibleCount > step
      ? initialSaved.visibleCount
      : step
  );

  // Scroll position still owed to the customer: a saved offset (> 0) awaiting
  // restoration once data renders, or null when nothing is pending.
  const pendingScroll = useRef(
    initialSaved && initialSaved.scrollTop > 0 ? initialSaved.scrollTop : null
  );
  const countRef = useRef(visibleCount);
  countRef.current = visibleCount;
  const lastStorageKeyRef = useRef(storageKey);
  const latestScrollRef = useRef(initialSaved?.scrollTop || 0);

  // Synchronously persist the current chunk + scroll offset (safe to invoke
  // right before navigating to a product details page).
  const savePosition = useCallback(() => {
    if (!storageKey) return;
    if (pendingScroll.current !== null) return;
    const top = readScrollTop();
    latestScrollRef.current = top;
    writeSaved(storageKey, {
      visibleCount: countRef.current,
      scrollTop: top,
    });
  }, [storageKey]);

  // Handle persistKey appearing later (e.g. brand slug resolving to brandId)
  // or switching to a different category/brand/showroom inside the same component.
  useEffect(() => {
    if (!storageKey) return undefined;
    if (lastStorageKeyRef.current === storageKey) return undefined;
    const prevKey = lastStorageKeyRef.current;
    lastStorageKeyRef.current = storageKey;

    const cameBack =
      navigationType === "POP" || getPreviousPath().startsWith("/product/");
    const saved = cameBack ? readSaved(storageKey) : null;

    if (saved) {
      countRef.current = Math.max(step, saved.visibleCount);
      setVisibleCount(countRef.current);
      pendingScroll.current = saved.scrollTop > 0 ? saved.scrollTop : null;
      latestScrollRef.current = saved.scrollTop;
    } else {
      pendingScroll.current = null;
      countRef.current = step;
      setVisibleCount(step);
      latestScrollRef.current = 0;
      // Only force-jump to top when genuinely switching between two loaded lists.
      if (prevKey) scrollToY(0, "auto");
    }
    return undefined;
  }, [storageKey, step, navigationType]);

  // Sentinel node (callback ref so the observer re-attaches on mount).
  const [sentinelNode, setSentinelNode] = useState(null);
  const sentinelRef = useCallback((node) => setSentinelNode(node), []);

  // Reveal next chunk on IntersectionObserver hit.
  useEffect(() => {
    if (!sentinelNode || visibleCount >= safeTotal) return undefined;
    const scroller = getScroller();
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((current) => Math.min(safeTotal, current + step));
        }
      },
      {
        root: scroller && scroller !== window ? scroller : null,
        rootMargin: "400px 0px",
        threshold: 0,
      }
    );
    observer.observe(sentinelNode);
    return () => observer.disconnect();
  }, [sentinelNode, visibleCount, safeTotal, step]);

  // Restore saved scroll offset once the restored chunk has rendered.
  // Retries across frames (~3s) until content height can hold target offset.
  useEffect(() => {
    if (!storageKey) return undefined;
    const target = pendingScroll.current;
    if (target == null || safeTotal <= 0) return undefined;

    let raf = 0;
    let frames = 0;
    let cancelled = false;

    const scroller = getScroller();
    const cancelOnUserScroll = () => {
      pendingScroll.current = null;
      cancelled = true;
    };
    if (scroller) {
      scroller.addEventListener("wheel", cancelOnUserScroll, { passive: true, once: true });
      scroller.addEventListener("touchmove", cancelOnUserScroll, { passive: true, once: true });
    }

    const attempt = () => {
      if (cancelled || pendingScroll.current == null) return;
      frames += 1;
      const el = getScroller();
      if (!el) return;
      const surface = el === window ? document.documentElement : el;
      const viewport = el === window ? window.innerHeight : el.clientHeight;
      const maxTop = Math.max(0, surface.scrollHeight - viewport);
      if (maxTop >= target - 1 || frames > 180) {
        scrollToY(Math.min(target, maxTop), "auto");
        latestScrollRef.current = Math.min(target, maxTop);
        pendingScroll.current = null;
        return;
      }
      raf = requestAnimationFrame(attempt);
    };

    raf = requestAnimationFrame(attempt);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (scroller) {
        scroller.removeEventListener("wheel", cancelOnUserScroll);
        scroller.removeEventListener("touchmove", cancelOnUserScroll);
      }
    };
  }, [storageKey, safeTotal, visibleCount]);

  // Track scroll position continuously + fallback lazy-load check for mobile
  // flick-scrolling inside #root (`100vh; overflow-y: auto`).
  useEffect(() => {
    const scroller = getScroller();
    if (!scroller) return undefined;

    let timer = null;
    const flushSave = () => {
      if (!storageKey || pendingScroll.current !== null) return;
      writeSaved(storageKey, {
        visibleCount: countRef.current,
        scrollTop: latestScrollRef.current,
      });
    };

    const onScroll = () => {
      const top = readScrollTop();
      latestScrollRef.current = top;

      // Fallback distance check guarantees lazy chunks keep loading on mobile
      // and desktop even if an IntersectionObserver tick is skipped.
      if (countRef.current < safeTotal) {
        const surface =
          scroller === window ? document.documentElement : scroller;
        const viewport =
          scroller === window ? window.innerHeight : scroller.clientHeight;
        if (surface.scrollHeight - (top + viewport) < 600) {
          setVisibleCount((current) => Math.min(safeTotal, current + step));
        }
      }

      if (!storageKey || pendingScroll.current !== null) return;
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        flushSave();
      }, 120);
    };

    const onPageHide = () => flushSave();

    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", onPageHide);
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", onPageHide);
      if (timer) clearTimeout(timer);
    };
  }, [storageKey, safeTotal, step]);

  // Start from the first chunk whenever the caller resets (filter/sort change).
  const reset = useCallback(() => {
    pendingScroll.current = null;
    latestScrollRef.current = 0;
    setVisibleCount(step);
    if (storageKey) {
      writeSaved(storageKey, { visibleCount: step, scrollTop: 0 });
    }
  }, [step, storageKey]);

  // A shrinking list (filters) must never render more rows than exist.
  const clampedVisible = Math.min(visibleCount, safeTotal);

  return {
    visibleCount: clampedVisible,
    sentinelRef,
    hasMore: clampedVisible < safeTotal,
    reset,
    savePosition,
  };
}

export default useIncrementalList;
