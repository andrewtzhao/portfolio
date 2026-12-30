"use client";

import "@fontsource/cmu-serif/index.css";
import "@fontsource/cmu-serif/latin-italic.css";
import "@fontsource/cmu-serif/700.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HomePage } from "@/app/home";
import { ProjectPage } from "@/app/project";
import { Paper } from "@/app/resume/paper";
import resume from "@/app/resume/resume.module.css";
import { OwnCode } from "@/app/shell";
import { withoutHidden, withSlugs } from "@/lib/projects";
import type { Site } from "@/lib/types";

export type ToPreview = {
  site: Site;
  /** "" is the home page, "resume" or a project's id. */
  view: string;
  /** Your scripts run when this is more than 0, and again each time it changes. */
  run: number;
  theme: "" | "light" | "dark";
  marks: string[];
};
export type FromPreview = { ready?: true; view?: string; scroll?: number; error?: string };

const send = (message: FromPreview) => parent.postMessage({ preview: message }, location.origin);

export function PreviewPage() {
  const [show, setShow] = useState<ToPreview | null>(null);
  const quiet = useRef(0); // until when scrolling is not the person's own

  useEffect(() => {
    if (parent === window) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== parent) return;
      if (e.data?.show) setShow(e.data.show);
      if (typeof e.data?.scrollTo === "number") {
        quiet.current = Date.now() + 150;
        scrollTo({ top: e.data.scrollTo, behavior: "instant" });
      }
    };
    const onScroll = () => Date.now() > quiet.current && send({ scroll: scrollY });
    const onError = (e: ErrorEvent) => send({ error: e.message });
    const onOwn = (e: Event) => {
      const { name, message } = (e as CustomEvent<{ name: string; message: string }>).detail;
      send({ error: `${name}: ${message}` });
    };
    addEventListener("message", onMessage);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("error", onError);
    addEventListener("own-code-error", onOwn);
    send({ ready: true });
    return () => {
      removeEventListener("message", onMessage);
      removeEventListener("scroll", onScroll);
      removeEventListener("error", onError);
      removeEventListener("own-code-error", onOwn);
    };
  }, []);

  const view = show?.view;
  useLayoutEffect(() => {
    scrollTo({ top: 0, behavior: "instant" }); // gives back a promise in new browsers, so it must not be returned
  }, [view]);
  const marks = show?.marks.join("|") ?? "";
  useEffect(() => {
    if (!marks) return;
    const first = marks.split("|").map((m) => document.querySelector(m)).find(Boolean);
    const timer = setTimeout(() => {
      if (!first) return;
      const { top, height } = first.getBoundingClientRect();
      quiet.current = Date.now() + 200; // each side finds its own place
      scrollTo({ top: scrollY + top - Math.max(40, (innerHeight - height) / 2), behavior: "instant" });
    }, 60);
    return () => clearTimeout(timer);
  }, [marks, view]);

  if (!show) return null;
  const site = withoutHidden(show.site);
  if (show.theme) site.style = { ...site.style, theme: show.theme };
  const project = withSlugs(show.site.projects).find((p) => p.id === view);

  return (
    <div
      key={show.run}
      onClickCapture={(e) => {
        const link = (e.target as Element).closest("a");
        if (!link) return;
        const url = new URL(link.href, location.href);
        if (url.origin !== location.origin) {
          // The browser opens it. Some popup blockers take window.open away.
          if (url.protocol.startsWith("http")) {
            link.target = "_blank";
            link.rel = "noopener";
          }
          return;
        }
        if (url.pathname === location.pathname && url.hash) return; // a heading on this page
        e.preventDefault();
        e.stopPropagation();
        const slug = url.pathname.match(/^\/projects\/([^/]+)/)?.[1];
        if (slug) send({ view: withSlugs(site.projects).find((p) => p.slug === slug)?.id ?? "" });
        else if (url.pathname === "/resume") send({ view: "resume" });
        else if (url.pathname === "/") send({ view: "" });
      }}
    >
      {view === "resume" ? (
        <main className={resume.desk} data-part="page" data-theme={show.theme || undefined}>
          <Paper site={site} />
          <OwnCode code={site.code} page="resume" run={show.run > 0} />
        </main>
      ) : project ? (
        <ProjectPage key={project.id} site={site} project={project} run={show.run > 0} />
      ) : (
        <HomePage site={site} run={show.run > 0} />
      )}
      {show.marks.length > 0 && (
        <style>{`:is(${show.marks.join(",")}){outline:2px solid #4c8dff!important;outline-offset:6px;border-radius:3px}`}</style>
      )}
    </div>
  );
}
