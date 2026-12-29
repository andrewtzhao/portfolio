import { ImageResponse } from "next/og";
import { readPublicSite } from "@/lib/store";

// The picture people see when your link is shared in a message or a post.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Portfolio";
export const dynamic = "force-static";

export default async function ShareImage() {
  const { name, intro } = await readPublicSite();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: 88, background: "#fff", color: "#17191a" }}>
        <div style={{ fontSize: 76, letterSpacing: -2 }}>{name}</div>
        <div style={{ marginTop: 20, fontSize: 34, lineHeight: 1.4, color: "#62676a" }}>{intro.split("\n")[0].slice(0, 150)}</div>
      </div>
    ),
    size,
  );
}
