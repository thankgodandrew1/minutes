import { Html, Head, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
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
