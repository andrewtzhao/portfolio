"use client";

import type { ReactNode } from "react";
import site from "@/app/site.module.css";
import type { Section, SectionItem } from "@/lib/types";
import styles from "./admin.module.css";
import { MoveTools, type ItemProps } from "./move-tools";
import { cx, DoneButton, Edit, Field, IconButton, moveTo, useReorder, useUi, type IconName } from "./ui";
import { EditWriteup } from "./write";

export const PRESETS: { name: string; kind: Section["kind"]; icon: IconName }[] = [
  { name: "Education", kind: "list", icon: "school" },
  { name: "Skills", kind: "skills", icon: "skills" },
  { name: "Awards", kind: "list", icon: "award" },
  { name: "Write anything", kind: "text", icon: "paragraph" },
];

/** A section's title, with the buttons for the whole section beside it. */
export function SectionHead(props: {
  id: string;
  title: string;
  placeholder: string;
  hidden?: boolean;
  first: boolean;
  last: boolean;
  onTitle: (title: string) => void;
  onMove: (step: 1 | -1) => void;
  children: ReactNode;
}) {
  const name = props.title || "this section";
  return (
    <div className={styles.sectionHead} data-head>
      <h2 className={site.heading}>
        <Edit id={`${props.id}-title`} label="Section title" placeholder={props.placeholder} value={props.title} onChange={props.onTitle} />
      </h2>
      <div className={styles.sectionTools}>
        <IconButton id={`${props.id}-up`} icon="up" label={`Move ${name} up`} disabled={props.first} onClick={() => props.onMove(-1)} />
        <IconButton id={`${props.id}-down`} icon="down" label={`Move ${name} down`} disabled={props.last} onClick={() => props.onMove(1)} />
        {props.children}
      </div>
    </div>
  );
}

export function EditSection({
  section: s,
  color,
  resets,
  newId,
  onChange,
}: {
  section: Section;
  color: string;
  resets: number;
  newId: () => string;
  onChange: (change: (now: Section) => Section) => void;
}) {
  const { focus } = useUi();
  const items = (change: (items: SectionItem[]) => SectionItem[]) => onChange((now) => ({ ...now, items: change(now.items) }));
  const { itemProps, handleProps } = useReorder((from, to) => items((all) => moveTo(all, (i) => i.id, from, to)));

  if (s.kind === "text")
    return (
      <EditWriteup
        key={resets}
        id={`${s.id}-text`}
        value={s.text}
        color={color}
        onChange={(text) => onChange((now) => ({ ...now, text }))}
      />
    );

  return (
    <div className={s.kind === "skills" ? site.skills : site.items}>
      {s.items.map((item, i) => (
        <Row
          key={item.id}
          kind={s.kind}
          item={item}
          onChange={(patch) => items((all) => all.map((x) => (x.id === item.id ? { ...x, ...patch } : x)))}
          first={i === 0}
          last={i === s.items.length - 1}
          onMove={(step) => {
            items((all) => moveTo(all, (x) => x.id, item.id, s.items[i + step].id));
            focus(`${item.id}-${step === 1 ? "later" : "earlier"}`, `${item.id}-${step === 1 ? "earlier" : "later"}`);
          }}
          onRemove={() => {
            items((all) => all.filter((x) => x.id !== item.id));
            focus(`${s.id}-add`);
          }}
          itemProps={itemProps(item.id)}
          handleProps={handleProps(item.id)}
        />
      ))}
      <button
        type="button"
        id={`${s.id}-add`}
        className={styles.addRow}
        aria-label={s.kind === "skills" ? "Add a group of skills" : "Add an entry"}
        onClick={() => {
          const id = newId();
          items((all) => [...all, { id, title: "", detail: "", date: "", url: "" }]);
          focus(`${id}-title`);
        }}
      >
        +
      </button>
    </div>
  );
}

function Row({
  kind,
  item,
  onChange,
  itemProps,
  ...tools
}: ItemProps & { kind: Section["kind"]; item: SectionItem; onChange: (patch: Partial<SectionItem>) => void }) {
  const { panel, setPanel, focus } = useUi();
  const name = item.title || "this entry";
  const id = `item-${item.id}`;
  const edit = (key: "title" | "detail" | "date", label: string, placeholder: string, multiline?: boolean) => (
    <Edit
      id={`${item.id}-${key}`}
      label={label}
      placeholder={placeholder}
      multiline={multiline}
      max={multiline ? 2000 : 200}
      value={item[key]}
      onChange={(value) => onChange({ [key]: value })}
    />
  );
  const move = <MoveTools id={item.id} name={name} vertical {...tools} />;

  if (kind === "skills")
    return (
      <div data-item {...itemProps} className={cx(styles.item, styles.skillRow)}>
        <dt>{edit("title", "Group", "Software")}</dt>
        <dd>{edit("detail", `Skills in ${name}`, "SolidWorks, Python, MATLAB", true)}</dd>
        <div className={styles.jobTools}>{move}</div>
      </div>
    );

  return (
    <div data-item {...itemProps} className={cx(styles.item, styles.entryRow, site.entry)}>
      <div>
        <div className={site.row}>
          <h3 className={site.title}>{edit("title", "Title", "Title")}</h3>
          <span className={site.date}>{edit("date", `Date of ${name}`, "Date")}</span>
        </div>
        <div className={site.text}>{edit("detail", `Details of ${name}`, "Details", true)}</div>
        {panel === id && (
          <form
            className={styles.panel}
            onSubmit={(e) => {
              e.preventDefault();
              setPanel("");
              focus(`${item.id}-link`);
            }}
          >
            <Field id={`${item.id}-url`} label="Link" placeholder="website.com" url value={item.url} onChange={(url) => onChange({ url })} />
            <div className={styles.panelActions}>
              <DoneButton disabled={false} />
            </div>
          </form>
        )}
      </div>
      <div className={styles.jobTools}>
        <IconButton
          id={`${item.id}-link`}
          icon="link"
          label={`Link for ${name}`}
          aria-expanded={panel === id}
          onClick={() => {
            setPanel(panel === id ? "" : id);
            focus(`${item.id}-url`);
          }}
        />
        {move}
      </div>
    </div>
  );
}
