"use client";

import styles from "./admin.module.css";
import { MenuButton, type MenuItem } from "./menu";
import { Icon, type useReorder } from "./ui";

export type ItemProps = {
  first: boolean;
  last: boolean;
  onMove: (step: 1 | -1) => void;
  onRemove: () => void;
  onCopy: () => void;
  itemProps: ReturnType<ReturnType<typeof useReorder>["itemProps"]>;
  handleProps: ReturnType<ReturnType<typeof useReorder>["handleProps"]>;
};

/** A handle to drag, and a menu with everything else, in words. */
export function MoveTools({ id, name, first, last, onMove, onRemove, onCopy, handleProps, hidden, onHide, vertical, extra = [] }: Omit<ItemProps, "itemProps"> & {
  id: string;
  name: string;
  hidden?: boolean;
  onHide?: (hidden: boolean) => void;
  vertical?: boolean;
  extra?: MenuItem[];
}) {
  return (
    <>
      {!(first && last) && (
        <span className={styles.grip} title="Drag to move" {...handleProps}>
          <Icon name="grip" />
        </span>
      )}
      <MenuButton
        id={`${id}-menu`}
        label={`Options for ${name}`}
        icon="more"
        items={() => [
          ...extra,
          ...(first && last
            ? []
            : [
                { name: "Move earlier", icon: vertical ? ("toUp" as const) : ("toLeft" as const), disabled: first, run: () => onMove(-1) },
                { name: "Move later", icon: vertical ? ("toDown" as const) : ("toRight" as const), disabled: last, run: () => onMove(1) },
              ]),
          { name: "Duplicate", icon: "copy", run: onCopy },
          ...(onHide ? [{ name: hidden ? "Show on the site" : "Hide from the site", icon: hidden ? ("shown" as const) : ("hidden" as const), run: () => onHide(!hidden) }] : []),
          { name: "Delete", icon: "trash", danger: true, run: onRemove },
        ]}
      />
    </>
  );
}
