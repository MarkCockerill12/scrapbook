import type { Metadata, Viewport } from "next";
import { ChromeRoot } from "@/chrome/ChromeRoot";
import "./globals.css";

// Vercel sets this at build time; previews need absolute image URLs.
const HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(HOST ? `https://${HOST}` : "http://localhost:3000"),
  title: "ScrapBook",
  openGraph: { siteName: "ScrapBook", type: "website", images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image" },
  description:
    "An ultimate collage of aesthetics. Every channel is a different decade, a different design language, and a different set of things to play with.",
};

export const viewport: Viewport = {
  // Pages are a fixed canvas scaled to fit, so pinch-zoom fights the layout rather
  // than helping it. themeColor keeps mobile browser chrome from breaking letterboxing.
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full">
        {children}
        <ChromeRoot />
      </body>
    </html>
  );
}
