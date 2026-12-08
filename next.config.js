/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  ...(process.env.MINUTES_DIST_DIR ? { distDir: process.env.MINUTES_DIST_DIR } : {}),
  async redirects() {
    return [
      { source: '/minutes', destination: '/?view=records', permanent: false },
      {
        source: '/organization',
        destination: '/?space=organization',
        permanent: false,
      },
      {
        source: '/individual',
        destination: '/?space=personal',
        permanent: false,
      },
      { source: '/family', destination: '/?space=group', permanent: false },
      {
        source: '/organization-account',
        destination: '/?create=organization',
        permanent: false,
      },
      {
        source: '/individual-account',
        destination: '/?create=personal',
        permanent: false,
      },
      {
        source: '/family-account',
        destination: '/?create=group',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
