import type { Metadata, Viewport } from "next";
import "./globals.css";
import { siteName, description, siteUrl } from "@/data/site";

export const metadata: Metadata = {
  title: siteName,
  description,
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  openGraph: {
    title: siteName,
    description,
    type: "website",
    images: ["/cover.png"],
  },
  icons: {
    icon: "/favicon.svg",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0b0f" },
    { media: "(prefers-color-scheme: light)", color: "#f4f2ee" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // 在首帧前应用主题，避免深浅色闪烁
  const boot = `(function(){try{var t=localStorage.getItem('musiz.theme');if(!t){t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';}document.documentElement.dataset.theme=t;}catch(e){}})();`;
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
