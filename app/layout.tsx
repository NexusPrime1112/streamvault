import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

export const metadata: Metadata = {
  title: "STREAMVAULT — Movies & Series Streaming Catalog",
  description: "Explore trending films, acclaimed series, and curated picks ready for instant playback."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        {/* Social Bar */}
        <Script
          id="ad-social-bar"
          src="https://bauval.org/14/6cdd839a3837ef0bda32fb4bda9b65e4"
          strategy="afterInteractive"
          data-cfasync="false"
        />
        {/* Popunder */}
        <Script
          id="ad-popunder"
          src="https://abscloud.org/1/ffca0be8b40012eb8e7063b2f97a8a07"
          strategy="afterInteractive"
          data-cfasync="false"
        />
      </body>
    </html>
  );
}
