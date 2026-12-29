import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Photos are shrunk in the browser first. Vercel's own cap is 4.5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default config;
