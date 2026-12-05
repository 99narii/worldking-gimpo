"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

type Position = { url: string; x: number; y: number };
const stateKey = "worldkingScroll";

// Restore after the destination renders: native restoration can clamp a long
// page's saved position to the height of the shorter page being left behind.
export default function ScrollRestoration() {
  const pathname = usePathname();
  const renderedPath = useRef(pathname);
  const pending = useRef<Position | null>(null);
  const restore = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    renderedPath.current = pathname;
    restore.current();
  }, [pathname]);

  useLayoutEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";
    let frame = 0;
    const url = () => location.pathname + location.search + location.hash;
    const save = () => {
      if (pending.current || renderedPath.current !== location.pathname) return;
      const position: Position = { url: url(), x: scrollX, y: scrollY };
      history.replaceState({ ...history.state, [stateKey]: position }, "");
    };
    restore.current = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const position = pending.current;
        if (!position || renderedPath.current !== location.pathname) return;
        // Let the router finish revealing its cached page before restoring.
        frame = requestAnimationFrame(() => {
          pending.current = null;
          if (position.url === url()) {
            window.scrollTo({ left: position.x, top: position.y, behavior: "instant" });
          }
        });
      });
    };
    const onPop = (event: PopStateEvent) => {
      const position = event.state?.[stateKey] as Position | undefined;
      pending.current = position?.url === url() ? position : null;
      restore.current();
    };
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("popstate", onPop);
    window.addEventListener("pagehide", save);
    document.addEventListener("click", save, true);
    const saved = history.state?.[stateKey] as Position | undefined;
    if (saved?.url === url()) {
      pending.current = saved;
      restore.current();
    }
    save();
    return () => {
      cancelAnimationFrame(frame);
      history.scrollRestoration = previous;
      window.removeEventListener("scroll", save);
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("click", save, true);
      restore.current = () => {};
    };
  }, []);

  return null;
}
