"use client";

import styles from "./admin.module.css";
import { Icon, IconButton, type useReorder } from "./ui";

export type ItemProps = {
  first: boolean;
  last: boolean;
  onMove: (step: 1 | -1) => void;
  onRemove: () => void;
  itemProps: ReturnType<ReturnType<typeof useReorder>["itemProps"]>;
  handleProps: ReturnType<ReturnType<typeof useReorder>["handleProps"]>;
};

export function MoveTools({ id, name, first, last, onMove, onRemove, handleProps, vertical }: Omit<ItemProps, "itemProps"> & { id: string; name: string; vertical?: boolean }) {
  return (
    <>
      {!(first && last) && (
        <>
          <span className={styles.grip} title="Drag to reorder" {...handleProps}>
            <Icon name="grip" />
          </span>
          <IconButton
            id={`${id}-earlier`}
            icon={vertical ? "up" : "back"}
            label={`Move ${name} earlier`}
            disabled={first}
            onClick={() => onMove(-1)}
          />
          <IconButton
            id={`${id}-later`}
            icon={vertical ? "down" : "forward"}
            label={`Move ${name} later`}
            disabled={last}
            onClick={() => onMove(1)}
          />
        </>
      )}
      <IconButton icon="trash" label={`Delete ${name}`} onClick={onRemove} />
    </>
  );
}

/** Keeps something in the editor but off the site. */
export function HideButton({ name, hidden, onChange }: { name: string; hidden: boolean; onChange: (hidden: boolean) => void }) {
  return (
    <IconButton
      icon={hidden ? "hidden" : "shown"}
      label={hidden ? `Show ${name} on the site` : `Hide ${name} from the site`}
      aria-pressed={hidden}
      onClick={() => onChange(!hidden)}
    />
  );
}
