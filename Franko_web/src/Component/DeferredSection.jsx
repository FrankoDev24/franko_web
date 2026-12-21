import { Suspense, useEffect, useRef, useState } from 'react';
import { getScroller } from '../utils/scrollTo';

// Reserve space to limit layout movement; load below-fold modules near the viewport on both mobile and desktop.
export default function DeferredSection({ children }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setVisible(true); return; }
    const scroller = getScroller();
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, {
      root: scroller && scroller !== window ? scroller : null,
      rootMargin: '200px 0px',
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <section ref={ref} style={{ minHeight: visible ? undefined : 380 }}>
    {visible && <Suspense fallback={null}>{children}</Suspense>}
  </section>;
}
