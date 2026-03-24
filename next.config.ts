import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Export as fully static site — no serverless functions needed
  // All ML inference runs in the browser, not on the server
  output: 'export',
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      os: false,
    };
    return config;
  },
};

export default nextConfig;
