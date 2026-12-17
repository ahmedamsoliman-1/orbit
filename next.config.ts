import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Google account avatars returned by Firebase Authentication.
    remotePatterns: [
      { protocol: "https", hostname: "**.googleusercontent.com" },
    ],
  },
};

export default nextConfig;
