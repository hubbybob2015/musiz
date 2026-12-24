import path from "node:path";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 静态导出：整站在 Vercel 免费额度下几乎零成本，也方便以后搬到任何静态托管
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@": path.resolve(process.cwd(), "src"),
    };
    return config;
  },
};

export default nextConfig;
