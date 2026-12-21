/** @type {import('next').NextConfig} */
const nextConfig = {
  // Für das Docker-Image (Task 13) baut NEXT_OUTPUT=standalone einen eigenständigen Server.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
