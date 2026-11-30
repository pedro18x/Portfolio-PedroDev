/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // `next lint` and the build's lint cover the tests and the email template too.
  eslint: { dirs: ["app", "components", "lib", "emails", "tests"] },
};

export default nextConfig;
