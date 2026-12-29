"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "./admin.module.css";
import { cx, Icon, type IconName } from "./ui";

/* One list for every menu: add something, find anything, or the options of one item. */

export type MenuItem = {
  name: string;
  icon?: IconName;
  group?: string;
  /** More words to find it by. */
  words?: string;
  /** A short note on the right, such as a shortcut. */
  note?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  run: () => void;
};

const matches = (item: MenuItem, query: string) => {
  const all = `${item.name} ${item.group ?? ""} ${item.words ?? ""}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => all.includes(word));
};

export function Menu({
  items,
  label,
  at,
  search,
  wide,
  onClose,
}: {
  items: MenuItem[];
  label: string;
  /** What it opens next to. Without it, the menu sits in the middle of the window. */
  at?: DOMRect;
  search?: string;
  /** Two columns, for long lists. */
  wide?: boolean;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef<Element | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(null);

  const found = useMemo(() => {
    const some = items.filter((i) => !query.trim() || matches(i, query.trim()));
    // Names that start with the search come first.
    const starts = (i: MenuItem) => Number(!i.name.toLowerCase().startsWith(query.trim().toLowerCase()));
    return query.trim() ? some.sort((a, b) => starts(a) - starts(b)) : some;
  }, [items, query]);

  useLayoutEffect(() => {
    before.current = document.activeElement;
    const el = box.current!;
    if (at) {
      const { offsetWidth: w, scrollHeight: h } = el;
      const below = innerHeight - at.bottom - 16;
      const above = at.top - 16;
      const up = below < Math.min(h, 280) && above > below;
      const maxHeight = Math.min(h + 2, up ? above : below, 460);
      setPlace({
        left: Math.max(8, Math.min(at.left, innerWidth - w - 8)),
        // Opened upwards, it stays by the cursor while the list gets shorter.
        ...(up ? { bottom: innerHeight - at.top + 6 } : { top: at.bottom + 6 }),
        maxHeight,
      });
    }
    (el.querySelector<HTMLElement>("input") ?? el).focus({ preventScroll: true });
  }, [at]);

  useEffect(() => {
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && onClose();
    addEventListener("pointerdown", out, true);
    return () => removeEventListener("pointerdown", out, true);
  }, [onClose]);

  useEffect(() => {
    box.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [active, found]);

  const leave = () => {
    onClose();
    (before.current as HTMLElement | null)?.focus?.({ preventScroll: true });
  };
  const pick = (item?: MenuItem) => {
    if (!item || item.disabled) return;
    leave();
    item.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) setActive((n) => (n + step + found.length) % Math.max(1, found.length));
    else if (e.key === "Enter" || (e.key === " " && !search)) pick(found[active]);
    else if (e.key === "Escape") leave();
    else if (e.key === "Tab") leave();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  let group: string | undefined;
  return createPortal(
    <div className={cx(styles.menuLayer, !at && styles.menuCenter)}>
      <div
        ref={box}
        className={cx(styles.menu, wide && !query && styles.menuWide)}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        style={at ? (place ?? { opacity: 0 }) : undefined}
        onKeyDown={onKeyDown}
      >
        {search && (
          <div className={styles.menuSearch}>
            <Icon name="search" />
            <input
              value={query}
              placeholder={search}
              aria-label={search}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
            />
          </div>
        )}
        <div className={styles.menuList} role="menu">
          {found.map((item, i) => {
            const heading: ReactNode =
              query || item.group === group ? null : item.group ? <h3 key={`g-${item.group}`}>{item.group}</h3> : i > 0 && <hr key={`line-${i}`} />;
            group = item.group;
            return [
              heading,
              <button
                key={`${item.group}-${item.name}`}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={item.danger ? styles.danger : undefined}
                data-active={i === active || undefined}
                disabled={item.disabled}
                onPointerMove={() => setActive(i)}
                onClick={() => pick(item)}
              >
                {item.checked !== undefined ? <i>{item.checked && <Icon name="check" />}</i> : item.icon && <Icon name={item.icon} />}
                <span>{item.name}</span>
                {(item.note ?? (query && item.group)) && <small>{item.note ?? item.group}</small>}
              </button>,
            ];
          })}
          {!found.length && <p>Nothing found</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A button that opens a menu. `items` runs when it opens, so the list is always current. */
export function MenuButton({
  label,
  icon,
  text,
  items,
  search,
  wide,
  id,
  className,
}: {
  label: string;
  icon: IconName;
  text?: string;
  items: () => MenuItem[];
  search?: string;
  wide?: boolean;
  id?: string;
  className?: string;
}) {
  const [at, setAt] = useState<DOMRect>();
  return (
    <>
      <button
        type="button"
        id={id}
        className={className ?? (text ? styles.button : styles.iconButton)}
        aria-label={text ? undefined : label}
        data-tip={text || at ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={Boolean(at)}
        onClick={(e) => setAt(e.currentTarget.getBoundingClientRect())}
      >
        <Icon name={icon} />
        {text && <span>{text}</span>}
      </button>
      {at && <Menu items={items()} label={label} at={at} search={search} wide={wide} onClose={() => setAt(undefined)} />}
    </>
  );
}
