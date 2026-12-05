/** @type {import('next').NextConfig} */
const nextConfig = {
  // Load unpdf from node_modules at runtime instead of bundling it, so the
  // deployed PDF parser runs exactly the code the tests exercise.
  serverExternalPackages: ['unpdf'],
};

module.exports = nextConfig;
