import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AgentMail SDK has a soft optional import on @x402/fetch (payments).
  // Externalizing keeps the bundler from trying to resolve it at build time.
  serverExternalPackages: ["agentmail"],
};

export default nextConfig;
