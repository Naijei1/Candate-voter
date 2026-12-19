import { pageMeta } from "@/lib/core/meta";
import type { Metadata, Viewport } from "next";
import { Public_Sans, Source_Serif_4 } from "next/font/google";
import { Suspense } from "react";
import { GoatCounter } from "@/components/layout/GoatCounter";
import { MobileNavigation } from "@/components/layout/MobileNavigation";
import { SessionProvider } from "@/components/site/SessionProvider";
import { ServiceWorker } from "@/components/layout/ServiceWorker";
import { SiteFooter, SiteHeader } from "@/components/layout/Chrome";
import { OfflineNotice } from "@/components/tv/client/Offline";
import { brand } from "@/content/brand";
import { withBasePath } from "@/lib/base-path";
import { PRODUCTION_ORIGIN } from "@/lib/api/public-origin";
import "./globals.css";

const serif = Source_Serif_4({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--tv-serif",
  display: "swap",
});
const sans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--tv-sans",
  display: "swap",
});

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#14171A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = pageMeta({
  metadataBase: new URL(withBasePath("/"), PRODUCTION_ORIGIN),
  path: "./",
  title: {
    default: "THE VOTE: Your U.S. Senate and House races",
    template: `%s · ${brand.name}`,
  },
  description: brand.description,
  applicationName: brand.name,
  appleWebApp: { title: brand.name },
  icons: { apple: [{ url: withBasePath("/icons/apple-touch-icon.png"), sizes: "180x180" }] },
  openGraph: {
    type: "website",
    siteName: brand.name,
    title: brand.name,
    description: brand.description,
    locale: "en_US",
    images: [{ url: "/video/vote-hero.jpg", alt: "Voters marking ballots." }],
  },
  twitter: {
    card: "summary_large_image",
    title: brand.name,
    description: brand.description,
    images: ["/video/vote-hero.jpg"],
  },
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className={`${serif.variable} ${sans.variable}`}>
      <body>
        <ServiceWorker />
        <Suspense fallback={null}><GoatCounter /></Suspense>
        <a className="skip absolute left-[16px] top-[-60px] z-[100] [background:var(--navy)] text-(--on-navy) [padding:12px_16px] rounded-ui" href="#main">Skip to content</a>
        <SessionProvider>
          <SiteHeader />
          <main id="main" tabIndex={-1}><OfflineNotice />{children}</main>
          <SiteFooter />
          <MobileNavigation />
        </SessionProvider>
      </body>
    </html>
  );
}
