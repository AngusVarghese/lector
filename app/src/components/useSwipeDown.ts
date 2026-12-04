import { useRef } from "react";

/** Blatt nach unten wischen schließt es (nur wenn der Inhalt ganz oben steht). */
export function useSwipeDown(onClose: () => void) {
  const start = useRef<number | null>(null);
  return {
    onTouchStart(e: React.TouchEvent<HTMLElement>) {
      const scroller = e.currentTarget.querySelector(".sheet-scroll");
      start.current = scroller && scroller.scrollTop > 0 ? null : e.touches[0].clientY;
    },
    onTouchEnd(e: React.TouchEvent<HTMLElement>) {
      if (start.current !== null && e.changedTouches[0].clientY - start.current > 70) onClose();
      start.current = null;
    },
  };
}
