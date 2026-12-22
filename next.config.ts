import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Google account avatars returned by Firebase Authentication.
    remotePatterns: [
      { protocol: "https", hostname: "**.googleusercontent.com" },
    ],
  },
};

export default withSentryConfig(nextConfig, {
  org: "aamsdn",
  project: "orbit",

  // Build-time auth token for source-map upload (set in Vercel, never committed)
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Upload a wider set of client files for readable production stack traces
  widenClientFileUpload: true,

  // Only print upload logs in CI
  silent: !process.env.CI,
});
