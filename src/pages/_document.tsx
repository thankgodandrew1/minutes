import { Html, Head, Main, NextScript } from 'next/document';
import { THEME_BOOT } from '@/lib/minutes/theme';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        {/* Sets light or dark before the first paint, so the page never flashes the wrong theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        {/* Brand icons: SVG for modern browsers, PNG/ICO fallbacks, and home-screen icons. */}
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link
          rel="icon"
          href="/brand/favicon-32.png"
          type="image/png"
          sizes="32x32"
        />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />
        <link rel="manifest" href="/site.webmanifest" />
        <meta name="theme-color" content="#7052ce" />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
