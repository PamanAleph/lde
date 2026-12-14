import type { NextConfig } from "next";

// cacheComponents stays off: the ADR relies on `export const dynamic = "force-dynamic"`.
const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
