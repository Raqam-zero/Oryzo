import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const halyardDisplay = localFont({
  src: "../../public/fonts/halyard-display-variable.woff2",
  weight: "100 900",
  variable: "--font-halyard-display",
  display: "swap",
});

const halyardText = localFont({
  src: "../../public/fonts/halyard-text-variable.woff2",
  weight: "100 800",
  variable: "--font-halyard-text",
  display: "swap",
});

const literata = localFont({
  src: "../../public/fonts/Literata.woff2",
  weight: "200 900",
  variable: "--font-literata",
  display: "swap",
});

const dmMono = localFont({
  src: "../../public/fonts/DM-Mono-400-Latin.woff2",
  weight: "400",
  variable: "--font-dm-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#000000",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://oryzo.ai"),
  title: "ORYZO AI",
  description:
    "A physical product, reimagined for the AI era, proving even the smallest idea can feel extraordinary.",
  authors: [{ name: "Lusion" }],
  robots: { index: true, follow: true },
  alternates: { canonical: "https://oryzo.ai/" },
  icons: {
    icon: [
      { url: "/meta/favicon-96x96.png", sizes: "96x96", type: "image/png" },
      { url: "/meta/favicon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/meta/favicon.ico",
    apple: [{ url: "/meta/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/meta/site.webmanifest",
  appleWebApp: { title: "ORYZO AI" },
  openGraph: {
    title: "ORYZO AI",
    description:
      "A physical product, reimagined for the AI era, proving even the smallest idea can feel extraordinary.",
    url: "https://oryzo.ai/",
    siteName: "ORYZO AI",
    type: "website",
    images: [{ url: "/meta/og_image.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "ORYZO AI",
    description:
      "A physical product, reimagined for the AI era, proving even the smallest idea can feel extraordinary.",
    images: ["/meta/og_image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${halyardDisplay.variable} ${halyardText.variable} ${literata.variable} ${dmMono.variable}`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
