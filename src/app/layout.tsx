import { NavigationProgress } from "@/components/tv/client/NavigationProgress";
import { DocumentLink } from "@/components/ui"; import { pageMeta, brand, withBasePath } from "@/lib/model"; import type { Metadata, Viewport } from "next";
import { Public_Sans, Source_Serif_4 } from "next/font/google"; import { Suspense } from "react"; import { Chrome, GoatCounter, ServiceWorker } from "@/components/layout";
import { SessionProvider } from "@/components/auth"; import { OfflineNotice } from "@/components/tv/client/Follow";
import { PRODUCTION_ORIGIN } from "@/lib/api"; import "./globals.css";
import { HERO_OG_IMAGE } from "../lib/hero-version";
const serif = Source_Serif_4({ subsets: ["latin"], weight: ["600", "700"], variable: "--tv-serif", display: "swap", });
const sans = Public_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--tv-sans", display: "swap", });
export const viewport: Viewport = { colorScheme: "dark", themeColor: "#0B0C0F", width: "device-width", initialScale: 1, viewportFit: "cover", };
export const metadata: Metadata = pageMeta({ metadataBase: new URL(withBasePath("/"), PRODUCTION_ORIGIN), path: "./", title: { default: "THE VOTE: Your U.S. Senate and House races", template: `%s · ${brand.name}`, }, description: brand.description, applicationName: brand.name,
  appleWebApp: { title: brand.name }, icons: { apple: [{ url: withBasePath("/icons/apple-touch-icon.png"), sizes: "180x180" }] },
  openGraph: { type: "website", siteName: brand.name, title: brand.name, description: brand.description, locale: "en_US", images: [{ url: HERO_OG_IMAGE, alt: "The U.S. Capitol and National Mall at night, seen from the air." }], },
  twitter: { card: "summary_large_image", title: brand.name, description: brand.description, images: [HERO_OG_IMAGE], }, });
export default function RootLayout({ children, }: Readonly<{ children: React.ReactNode; }>) { return (<html lang="en" data-theme="dark" className={`${serif.variable} ${sans.variable}`}><body><Suspense fallback={null}><NavigationProgress /></Suspense><ServiceWorker /> <Suspense fallback={null}><GoatCounter /></Suspense>
        <DocumentLink className="skip absolute p-3 rounded-ui" href="#main">Skip to content</DocumentLink> <SessionProvider><Chrome><OfflineNotice />{children}</Chrome></SessionProvider></body></html>); }
