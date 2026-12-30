"use client";

import type { ReactNode } from "react";
import type { GalleryPhoto } from "@/lib/blocks";
import { Deck } from "./deck";

/** Photos to click through. The box has the shape of the first one. */
export function PhotoDeck({ photos, title, tools }: { photos: GalleryPhoto[]; title: string; tools?: (photo: GalleryPhoto, i: number) => ReactNode }) {
  const ratio = Math.max(0.8, Math.min(2.4, photos[0].width / photos[0].height));
  return (
    <Deck label={title} unit="Photo" count={photos.length} ratio={ratio}>
      {(at) => (
        <>
          <img src={photos[at].src} alt={`${title}, ${at + 1}`} draggable={false} />
          {/* The next one, so it is there when you click. */}
          {photos[at + 1] && <link rel="prefetch" as="image" href={photos[at + 1].src} />}
          {tools?.(photos[at], at)}
        </>
      )}
    </Deck>
  );
}
