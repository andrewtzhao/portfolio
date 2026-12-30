import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  // For hosts that only serve files, such as GitHub Pages. app/admin has to be left out there.
  output: process.env.STATIC_SITE ? "export" : undefined,
  trailingSlash: Boolean(process.env.STATIC_SITE), // every page is a folder, which any host can serve
  experimental: {
    agentUpgrade: false,
    // Photos are shrunk in the browser first. Vercel's own cap is 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default config;
