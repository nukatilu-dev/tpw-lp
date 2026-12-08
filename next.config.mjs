/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },

  allowedDevOrigins: ['10.0.0.250'],

  experimental: {
    cpus: 4,
    useTypeScriptCli: false,
    webpackMemoryOptimizations: true,
    webpackBuildWorker: true,
  },

  distDir:
    process.env.NODE_ENV === 'development'
      ? '.next-dev'
      : '.next-deploy',
};

export default nextConfig;
