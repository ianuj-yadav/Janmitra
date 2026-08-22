import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Docker builds opt in via BUILD_STANDALONE=1 (see docker/frontend.Dockerfile);
  // local `next start` requires this to stay off.
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  images: {
    remotePatterns: [],
  },
};

export default nextConfig;
