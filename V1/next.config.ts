import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** This app folder (tracebar-nextjs), not a parent dir that has a stray lockfile. */
const appRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  output: "standalone",
  // Required for portable/standalone: pg must be loaded from node_modules at runtime.
  serverExternalPackages: ["pg", "bcryptjs", "nodemailer"],
  // Parent TraceBar_Nextjs/ may contain package-lock.json without package.json;
  // Turbopack then infers the wrong root (e.g. src/app). Pin to this project.
  turbopack: {
    root: appRoot,
  },
  // Opening http://127.0.0.1:3000 blocks dev client/HMR vs localhost; login JS won't run.
  allowedDevOrigins: ["127.0.0.1", "192.168.1.83"],
};

export default nextConfig;
