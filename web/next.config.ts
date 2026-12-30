import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // A planilha de Publicidade (.xlsx) chega por Server Action; o teto da Vercel é 4,5 MB.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
