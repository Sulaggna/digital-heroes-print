/** @type {import('next').NextConfig} */
const nextConfig = {
  // Native / filesystem-heavy packages used by the server-side print engine.
  serverExternalPackages: ['@resvg/resvg-js', 'pdfkit', 'svg-to-pdfkit', 'fontkit'],
  // Make sure the bundled fonts ship with every serverless function that renders artwork.
  outputFileTracingIncludes: {
    '/**': ['./public/fonts/**', './node_modules/pdfkit/js/standard-fonts/**', './node_modules/pdfkit/js/data/**'],
  },
  images: { remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co' }] },
};
export default nextConfig;
