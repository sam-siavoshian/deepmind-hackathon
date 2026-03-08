import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "playwright",
    "@browserbasehq/stagehand",
    "chromadb",
  ],
};

export default nextConfig;
