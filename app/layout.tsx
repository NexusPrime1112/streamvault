import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "STREAMVAULT — Movies & Series Streaming Catalog",
  description: "Explore trending films, acclaimed series, and curated picks ready for instant playback."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
