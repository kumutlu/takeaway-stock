/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    instrumentationHook: true,
    typedRoutes: true
  }
};

export default nextConfig;
