import { useEffect, type RefObject } from "react";

/** Moves a box above the whole page while `full` is on, so what is in it does not load twice. */
export function useFullScreen(box: RefObject<HTMLElement | null>, full: boolean) {
  useEffect(() => {
    const area = box.current;
    if (!full || !area) return;
    const page = document.documentElement;
    const before = page.style.overflow;
    area.popover = "manual";
    area.showPopover();
    area.focus({ preventScroll: true });
    page.style.overflow = "hidden";
    const outside = (e: FocusEvent) => {
      if (!area.contains(e.target as Node)) area.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("focusin", outside);
      page.style.overflow = before;
      if (area.isConnected) area.hidePopover();
      area.popover = null;
    };
  }, [box, full]);
}
