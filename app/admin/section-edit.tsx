"use client";

import type { ReactNode } from "react";
import site from "@/app/site.module.css";
import type { Section, SectionItem } from "@/lib/types";
import styles from "./admin.module.css";
import { MenuButton, type MenuItem } from "./menu";
import { MoveTools, type ItemProps } from "./move-tools";
import { EditPhotos } from "./photos";
import { RichEdit } from "./rich-edit";
import { cx, Edit, Field, IconButton, moveTo, Icon, useReorder, useUi, type IconName } from "./ui";
import { EditWriteup } from "./write";

export type Preset = { name: string; kind: Section["kind"]; icon: IconName; title?: string; words?: string };
export const PRESETS: Preset[] = [
  { name: "Education", kind: "list", icon: "school" },
  { name: "Skills", kind: "skills", icon: "skills" },
  { name: "Awards", kind: "list", icon: "award" },
  { name: "Certifications", kind: "list", icon: "check" },
  { name: "Publications", kind: "list", icon: "book", words: "papers research" },
  { name: "Volunteering", kind: "list", icon: "people" },
  { name: "Languages", kind: "skills", icon: "audio" },
  { name: "Numbers", kind: "numbers", icon: "numbers", title: "", words: "stats figures" },
  { name: "Quotes", kind: "quotes", icon: "quote", title: "", words: "testimonials recommendations" },
  { name: "Photos and videos", kind: "photos", icon: "photo", title: "", words: "gallery" },
  { name: "Write anything", kind: "text", icon: "paragraph", title: "", words: "blank custom text media code demo" },
];

/** A section's title, with its options beside it. */
export function SectionHead(props: {
  id: string;
  title: string;
  placeholder: string;
  first: boolean;
  last: boolean;
  onTitle: (title: string) => void;
  onMove: (step: 1 | -1) => void;
  /** More options, such as delete. */
  items?: MenuItem[];
  children?: ReactNode;
}) {
  const name = props.title || "this section";
  return (
    <div className={styles.sectionHead} data-head>
      <h2 className={site.heading}>
        <Edit id={`${props.id}-title`} label="Section title" placeholder={props.placeholder} value={props.title} onChange={props.onTitle} />
      </h2>
      <div className={styles.sectionTools}>
        {props.children}
        <MenuButton
          id={`${props.id}-menu`}
          label={`Options for ${name}`}
          icon="more"
          items={() => [
            { name: "Move section up", icon: "up", disabled: props.first, run: () => props.onMove(-1) },
            { name: "Move section down", icon: "down", disabled: props.last, run: () => props.onMove(1) },
            ...(props.items ?? []),
          ]}
        />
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

  if (s.kind === "photos")
    return <EditPhotos id={`${s.id}-photos`} cover={false} images={s.images} onChange={(change) => onChange((now) => ({ ...now, images: change(now.images) }))} />;

  const list = { skills: site.skills, numbers: site.numbers, quotes: site.quotes, list: site.items }[s.kind];
  const one = { skills: "Add a group", numbers: "Add a number", quotes: "Add a quote", list: "Add an entry" }[s.kind];
  return (
    <div className={list}>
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
            focus(`${item.id}-menu`);
          }}
          onCopy={() => {
            const id = newId();
            items((all) => all.flatMap((x) => (x.id === item.id ? [x, { ...x, id }] : [x])));
            focus(`${id}-title`);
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
        onClick={() => {
          const id = newId();
          items((all) => [...all, { id, title: "", detail: "", date: "", url: "" }]);
          focus(`${id}-title`);
        }}
      >
        <Icon name="plus" />
        {one}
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
  const edit = (key: "title" | "detail" | "date", label: string, placeholder: string, rich?: boolean) => {
    const field = { id: `${item.id}-${key}`, label, placeholder, value: item[key], onChange: (value: string) => onChange({ [key]: value }) };
    return rich ? <RichEdit {...field} max={2000} /> : <Edit {...field} />;
  };
  const move = <MoveTools id={item.id} name={name} vertical {...tools} />;

  if (kind === "skills")
    return (
      <div data-item {...itemProps} className={cx(styles.item, styles.skillRow)}>
        <dt>{edit("title", "Group", "Group")}</dt>
        <dd>{edit("detail", `Skills in ${name}`, "One, two, three", true)}</dd>
        <div className={styles.jobTools}>{move}</div>
      </div>
    );

  if (kind === "numbers")
    return (
      <div data-item {...itemProps} className={styles.item}>
        <dt>{edit("detail", `What ${name} counts`, "What it counts", true)}</dt>
        <dd>{edit("title", "Number", "120+")}</dd>
        <div className={cx(styles.jobTools, styles.corner)}>{move}</div>
      </div>
    );

  if (kind === "quotes")
    return (
      <figure data-item {...itemProps} className={styles.item}>
        <blockquote>{edit("detail", "Quote", "What they said", true)}</blockquote>
        <figcaption>
          {edit("title", "Who said it", "Name")}
          <span>{edit("date", "Who they are", "Role")}</span>
        </figcaption>
        <div className={cx(styles.jobTools, styles.corner)}>{move}</div>
      </figure>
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
              <button className={styles.primary}>Done</button>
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
