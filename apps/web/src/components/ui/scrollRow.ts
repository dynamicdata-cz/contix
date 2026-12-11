import { useEffect, type RefObject } from "react";

/**
 * Vodorovně posouvatelný řádek záložek (v1.188.1): posuvník je skrytý (v Safari s trvale zobrazenými posuvníky
 * překrýval text záložek), okraj se skrytými záložkami plynule vybledne (`data-fade-left` / `data-fade-right`,
 * styl `.scroll-row` ve styles.css), kolečko myši posouvá do stran a aktivní záložka se posune do viditelné části.
 * Šířky se přepočítají i po pozdějším vykreslení (písma, překlady) – sleduje se řádek i jednotlivé záložky.
 */
export function useScrollRow(ref: RefObject<HTMLElement | null>, activeSelector: string, activeKey: unknown) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let userScrolled = false;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.toggleAttribute("data-fade-left", el.scrollLeft > 2);
      el.toggleAttribute("data-fade-right", max - el.scrollLeft > 2);
    };
    const reveal = () => {
      const active = el.querySelector<HTMLElement>(activeSelector);
      if (!active) return;
      const left = active.offsetLeft - el.offsetLeft;
      if (left < el.scrollLeft || left + active.offsetWidth > el.scrollLeft + el.clientWidth) el.scrollLeft = Math.max(0, left - 24);
    };
    const onWheel = (e: WheelEvent) => {
      // svislé kolečko → posun do stran, jen když je co posouvat a uživatel neposouvá vodorovně sám
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const before = el.scrollLeft;
      el.scrollLeft += e.deltaY;
      if (el.scrollLeft !== before) {
        userScrolled = true;
        e.preventDefault();
      }
    };
    const onResize = () => {
      if (!userScrolled) reveal();
      update();
    };
    reveal();
    update();
    el.addEventListener("scroll", update, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", () => (userScrolled = true), { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (ro) {
      ro.observe(el);
      for (const c of Array.from(el.children)) ro.observe(c);
    }
    return () => {
      el.removeEventListener("scroll", update);
      el.removeEventListener("wheel", onWheel);
      ro?.disconnect();
    };
  }, [ref, activeSelector, activeKey]);
}
