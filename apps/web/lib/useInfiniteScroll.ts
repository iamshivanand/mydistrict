import { useEffect, useRef } from "react";

interface Options {
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void | Promise<void>;
  thresholdPx?: number;
}

/**
 * Triggers `onLoadMore` automatically when the sentinel approaches the viewport
 * OR when the window scrollbar nears/hits the bottom of the page.
 */
export function useInfiniteScroll({ hasMore, loadingMore, onLoadMore, thresholdPx = 320 }: Options) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hasMore || loadingMore) return;

    const el = sentinelRef.current;
    let obs: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      obs = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) void onLoadMore();
        },
        { rootMargin: `${thresholdPx}px` }
      );
      obs.observe(el);
    }

    const onScroll = () => {
      const doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - thresholdPx) {
        void onLoadMore();
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    // Also check immediately in case the current page content doesn't fill the viewport
    onScroll();

    return () => {
      obs?.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [hasMore, loadingMore, onLoadMore, thresholdPx]);

  return sentinelRef;
}
