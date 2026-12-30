"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { Deck } from "./deck";
import styles from "./site.module.css";

/** A PDF or slides, one page at a time. The PDF code only loads on pages that have one. */
export function Pdf({ src, title, name }: { src: string; title: string; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(16 / 9);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    let close = () => {};
    setDoc(null);
    setFailed(false);
    const load = async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
      if (gone) return;
      const task = pdfjs.getDocument({ url: new URL(src, location.href).href, wasmUrl: new URL("/pdfjs/", location.href).href });
      close = () => void task.destroy();
      const opened = await task.promise;
      const { width, height } = (await opened.getPage(1)).getViewport({ scale: 1 });
      if (gone) return;
      setRatio(width / height);
      setDoc(opened);
    };
    // Waits until it is about to be on screen.
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        watch.disconnect();
        load().catch((error) => {
          if (gone) return;
          console.warn("Showing the browser's own PDF view instead.", error);
          setFailed(true);
        });
      },
      { rootMargin: "400px" },
    );
    watch.observe(box.current!);
    return () => {
      gone = true;
      watch.disconnect();
      close();
    };
  }, [src]);

  return (
    <div ref={box}>
      {failed ? (
        // Some websites do not let others read their files.
        <>
          <iframe src={`${src}#view=FitH`} title={title} loading="lazy" />
          {name && <Name src={src} name={name} />}
        </>
      ) : (
        <Deck label={title} unit="Page" count={doc?.numPages ?? 0} ratio={ratio} name={name && <Name src={src} name={name} />}>
          {(at) => doc && <Page doc={doc} at={at} />}
        </Deck>
      )}
    </div>
  );
}

const Name = ({ src, name }: { src: string; name: string }) => (
  <a href={src} target="_blank" rel="noopener">{name}</a>
);

/** Draws a page as sharp as the space it has, and gets the next one ready. */
function Page({ doc, at }: { doc: PDFDocumentProxy; at: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(new Map<string, HTMLCanvasElement>());
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [words, setWords] = useState("");

  useEffect(() => {
    const parent = canvas.current!.parentElement!;
    const watch = new ResizeObserver(() => setArea({ w: parent.clientWidth, h: parent.clientHeight }));
    watch.observe(parent);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!area.w || !area.h) return;
    let gone = false;
    let stop = () => {};
    const draw = async (index: number) => {
      const page = await doc.getPage(index + 1);
      const real = page.getViewport({ scale: 1 });
      const fit = Math.min(area.w / real.width, area.h / real.height);
      const key = `${index} ${fit}`;
      const ready = drawn.current.get(key);
      if (ready || gone) return { sheet: ready, page, width: real.width * fit };
      const sharp = Math.min(devicePixelRatio || 1, 3000 / (Math.max(real.width, real.height) * fit));
      const viewport = page.getViewport({ scale: fit * Math.max(1, sharp) });
      const sheet = document.createElement("canvas");
      sheet.width = Math.ceil(viewport.width);
      sheet.height = Math.ceil(viewport.height);
      const task = page.render({ canvas: sheet, viewport });
      stop = () => task.cancel();
      await task.promise;
      drawn.current.set(key, sheet);
      if (drawn.current.size > 6) drawn.current.delete(drawn.current.keys().next().value!);
      return { sheet, page, width: real.width * fit };
    };
    (async () => {
      const { sheet, page, width } = await draw(at);
      const shown = canvas.current;
      if (gone || !sheet || !shown) return;
      shown.width = sheet.width;
      shown.height = sheet.height;
      shown.style.width = `${width}px`;
      shown.getContext("2d")!.drawImage(sheet, 0, 0);
      const text = await page.getTextContent();
      if (gone) return;
      setWords(text.items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ").trim().slice(0, 3000));
      if (at + 1 < doc.numPages) await draw(at + 1);
    })().catch((error) => {
      if (!gone) console.error(error);
    });
    return () => {
      gone = true;
      stop();
    };
  }, [doc, at, area]);

  return <canvas ref={canvas} className={styles.sheet} role="img" aria-label={words || `Page ${at + 1}`} />;
}
