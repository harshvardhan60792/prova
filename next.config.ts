import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ],
  }],
  // The embedding model is loaded from disk at runtime, so keep these packages
  // out of the bundle and make sure their data files ship with the functions.
  serverExternalPackages: [
    "@energetic-ai/core",
    "@energetic-ai/embeddings",
    "@energetic-ai/model-embeddings-en",
  ],
  outputFileTracingIncludes: {
    "/api/retrieve": ["./node_modules/@energetic-ai/**/dist/**/*"],
    "/api/similarity": ["./node_modules/@energetic-ai/**/dist/**/*"],
    "/api/follow": ["./node_modules/@energetic-ai/**/dist/**/*"],
  },
};

export default nextConfig;
