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

const iconStyles = [
  "[&_.ic]:w-[24px] [&_.ic]:h-[24px] [&_.ic]:[fill:none] [&_.ic]:[stroke:currentColor] [&_.ic]:[stroke-width:1.8]",
  "[&_.ic]:[stroke-linecap:round] [&_.ic]:[stroke-linejoin:round] [&_.ic]:flex-none [&_.ic.sm]:w-[18px]",
  "[&_.ic.sm]:h-[18px] [&_.ic.xs]:w-[14px] [&_.ic.xs]:h-[14px] [&_.ic.lg]:w-[26px] [&_.ic.lg]:h-[26px]",
].join(" ");

const pageStyles = [
  "[&_:where(main_:where(p,dd,td,figcaption,li)_a:not([class]))]:inline-block [&_:where(main_:where(p,dd,td,figcaption,li)_a:not([class]))]:min-w-[44px]",
  "[&_:where(main_:where(p,dd,td,figcaption,li)_a:not([class]))]:py-[13px] [&_:where(main_:where(p,dd,td,figcaption,li)_a:not([class]))]:-my-[13px]",
  "[&_.sec-t.sm]:[font-size:var(--fs-2)] [&_.viewall]:inline-flex [&_.viewall]:items-center [&_.viewall]:gap-[6px]",
  "[&_.viewall]:font-semibold [&_.viewall]:whitespace-nowrap [&_.viewall]:min-h-[44px] [&_.viewall]:no-underline",
  "[&_.viewall]:text-(--map-on) [&_.viewall:hover]:underline [&_.empty]:p-[32px] [&_.empty]:[border-radius:var(--r)]",
  "[&_.empty]:[background:var(--band)] [&_.empty.sm]:[padding:20px_24px]",
  "[&_.empty.sm_.empty-t]:[font:600_18px/1.4_var(--sans)] [&_.empty_p_+_p]:text-(--ink-2) [&_.empty_p_+_p]:mt-[6px]",
  "[&_.empty_p_+_p]:max-w-[64ch] [&_[role='tabpanel']]:pt-[32px] [&_[data-tabpanel]:focus-visible]:[outline-offset:8px]",
  "[&_dialog]:[border:0] [&_dialog]:p-0 [&_dialog]:[background:transparent] [&_dialog]:text-(--ink)",
  "[&_dialog]:max-w-[none] [&_dialog]:max-h-[none] [&_#ask-out]:mt-[40px] [&_#s-out]:mt-[16px] [&_mark]:rounded-[3px]",
  "[@media(max-width:760px)]:text-[18px] [@media(max-width:760px)]:[&_.sec-t]:text-[22px]",
  "[@media(max-width:760px)]:[&_.sec-t.sm]:text-[22px] [@media(max-width:760px)]:[&_.sec-head]:mb-[16px]",
  "[&_main_h1:first-of-type]:[animation:v5in_.5s_ease-out_both]",
  "[@media(max-width:760px)]:[&_main]:[padding-bottom:var(--tb)] [@media(max-width:760px)]:[&_#v-statewide]:pt-0",
  "[@media(max-width:760px)]:[&_#v-congressional]:pt-0 [@media(max-width:760px)]:[&_#v-county]:pt-0",
  "[&_time]:tabular-nums [&_h1]:[text-wrap:balance] [&_h2]:[text-wrap:balance] [&_h3]:[text-wrap:balance]",
  "[&_.sec-t]:[text-wrap:balance] [background:var(--bg)] [&_mark]:[background:rgb(171_180_190_/_28%)]",
  "[&_mark]:text-(--text) [&_#ask-sugg]:mt-[16px] [&_#ask-sugg]:[flex-wrap:nowrap] [&_#ask-sugg]:justify-start",
  "[&_#ask-sugg]:overflow-x-auto [&_#ask-sugg]:[scrollbar-width:none] [&_#ask-sugg]:[margin-inline:-16px]",
  "[&_#ask-sugg]:[padding:0_40px_0_16px] [&_#ask-sugg]:[scroll-snap-type:x_proximity]",
  "[&_#ask-sugg]:[scroll-padding-inline:16px]",
  "[&_#ask-sugg]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)]",
  "[&_#ask-sugg]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)]",
  "[@media(min-width:761px)]:[&_#ask-sugg]:[flex-wrap:nowrap] [@media(min-width:761px)]:[&_#ask-sugg]:justify-start",
  "[@media(min-width:761px)]:[&_#ask-sugg]:[overflow:visible] [@media(min-width:761px)]:[&_#ask-sugg]:[margin-inline:0]",
  "[@media(min-width:761px)]:[&_#ask-sugg]:[padding-inline:0]",
  "[@media(min-width:761px)]:[&_#ask-sugg]:[-webkit-mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)]",
  "[@media(min-width:761px)]:[&_#ask-sugg]:[mask-image:linear-gradient(90deg,_#000_calc(100%_-_40px),_transparent)]",
  "[@media(min-width:761px)]:[&:has(#v-statewide)_.seg]:mt-[12px] [&_#ask-out]:max-w-[880px]",
  "[@media(min-width:761px)]:[&_#ask-sugg]:overflow-x-auto [@media(min-width:761px)]:[&_#ask-sugg]:[padding:0_40px_0_0]",
  "[@media(min-width:761px)]:[&_#ask-sugg]:max-w-[880px] [@media(min-width:761px)]:[&_#ask-sugg]:[scrollbar-width:none]",
  "[@media(min-width:900px)]:[&_#ask-sugg]:flex-wrap [@media(min-width:900px)]:[&_#ask-sugg]:[overflow:visible]",
  "[@media(min-width:900px)]:[&_#ask-sugg]:[margin-inline:0] [@media(min-width:900px)]:[&_#ask-sugg]:p-0",
  "[@media(min-width:900px)]:[&_#ask-sugg]:[-webkit-mask-image:none]",
  "[@media(min-width:900px)]:[&_#ask-sugg]:[mask-image:none] [&_details:not([open])_>_:not(summary)]:hidden",
  "[&_>_main]:[flex:1_0_auto] [@media(min-width:761px)]:text-[16px] [&_.sec-t]:text-(--text) [&_p]:[text-wrap:pretty]",
  "[&_li]:[text-wrap:pretty] [&_dd]:[text-wrap:pretty] [&_blockquote]:[text-wrap:pretty]",
  "[&_figcaption]:[text-wrap:pretty]",
  "[&_:is(h1,_h2,_.sl-h,_.sec-t,_.t-h1,_.hh-t,_.h2h-n,_.mstats_dd.num,_.brand-name)]:text-(--cream)",
  "[&_:is(.sl.c,_.hh-c,_.ab-chips,_.cp-sum,_[class*='center'])_:is(p,_.eyebrow)]:max-w-[none]",
  "[&_:is(.sl.c,_.hh-c,_.ab-chips,_.cp-sum,_[class*='center'])_:is(p,_.eyebrow)]:[margin-inline:auto]",
  "[&_:is(.al,_.cr-a,_.nb,_.mstats_>_div,_.h2h-s,_.ra,_.card,_.estat,_.enote,_.vtag,_.hnotes,_.crow2_.cr-a)]:[border-color:transparent]",
  "[&_:is(.mbox,_.cp-box,_.em-card)]:[background:var(--surface)] [&_:is(.won-h,_.tk-tag,_.i.sw)]:rounded-[4px]",
  "[&_form.form]:grid [&_form.form]:gap-[16px] [&_form.form]:max-w-[520px] [&_form.form]:mt-[24px]",
  "[&_form.form]:[justify-items:start] [&_ul:has(>_.cp-row)]:w-full [&_ul:has(>_.is-r)]:w-full [&_.empty]:max-w-[none]",
  "[&_.next-note]:flex [&_.next-note]:flex-wrap [&_.next-note]:items-baseline [&_.next-note]:[gap:4px_12px]",
  "[&_.next-note]:[margin:24px_0] [&_.next-note]:[padding:14px_0] [&_.next-note]:[border-top:1px_solid_var(--border)]",
  "[&_.next-note]:[border-bottom:1px_solid_var(--border)] [&_.next-note]:text-(--text) [&_.next-note]:max-w-[none]",
  "[&_:is(.card,_.ab-f,_.mbox,_.em-card,_.al,_.h2h-s,_.ra)]:[box-shadow:none] [&_.sec-t_a]:no-underline",
  "[&_.sec-t_a:hover]:underline [&_#start-here]:[scroll-margin-top:var(--hdr-h)]",
  "[&_#map]:[scroll-margin-top:var(--hdr-h)]",
].join(" ");

const breadcrumbsStyles = [
  "[&_.crumbs]:flex [&_.crumbs]:flex-wrap [&_.crumbs]:items-center [&_.crumbs]:gap-[4px] [&_.crumbs]:pt-[24px]",
  "[&_.crumbs]:text-[16px] [&_.crumbs]:text-(--ink-2) [&_.crumbs_a]:text-(--ink-2) [&_.crumbs_a]:min-h-[32px]",
  "[&_.crumbs_a]:inline-flex [&_.crumbs_a]:items-center [&_.crumbs_.sep]:inline-flex [&_.crumbs_.sep]:text-(--line-2)",
  "[&_.crumbs_[aria-current]]:text-(--ink) [@media(pointer:coarse)]:[&_.crumbs_a]:min-h-[44px]",
  "[@media(pointer:coarse)]:[&_.crumbs_a]:inline-flex [@media(pointer:coarse)]:[&_.crumbs_a]:items-center",
  "[@media(max-width:760px)]:[&:has(#v-statewide)_.crumbs]:hidden",
  "[@media(max-width:760px)]:[&:has(.chead)_.crumbs]:pt-[4px] [&_.crumb-up]:hidden!",
  "[@media(max-width:760px)]:[&_.crumbs]:[flex-wrap:nowrap] [@media(max-width:760px)]:[&_.crumbs]:overflow-hidden",
  "[@media(max-width:760px)]:[&_.crumbs]:whitespace-nowrap",
  "[@media(max-width:760px)]:[&_.crumbs_>_:not(.crumb-up)]:hidden!",
  "[@media(max-width:760px)]:[&_.crumbs_>_.crumb-up]:inline-flex!",
  "[@media(max-width:760px)]:[&_.crumbs_>_.crumb-up]:items-center",
  "[@media(max-width:760px)]:[&_.crumbs_>_.crumb-up]:min-h-[44px]",
  "[@media(max-width:760px)]:[&_.crumbs_>_.crumb-up]:font-semibold",
  "[&_main:has(.page-root,_.crumbs)]:[background:radial-gradient(70%_360px_at_50%_-120px,_rgb(128_142_157_/_12%),_transparent_70%)_no-repeat]",
].join(" ");

const peopleStyles = [
  "[&_.ptag]:inline-flex [&_.ptag]:items-center [&_.ptag]:h-[28px] [&_.ptag]:[padding:0_10px]",
  "[&_.ptag]:[font:700_14px/1_var(--sans)] [&_.ptag]:text-(--chip-text) [&_.ptag]:[background:var(--chip-bg)]",
  "[&_.ptag]:whitespace-nowrap [&_.ptag]:[vertical-align:middle] [&_.ptag.wi]:[background:var(--chip-bg)]",
  "[&_.ptag.wi]:text-(--chip-text) [&_.ptag.wi]:[box-shadow:none] [&_.ptag.sm]:h-[24px] [&_.ptag.sm]:[padding:0_8px]",
  "[&_.ptag.sm]:text-[14px] [&_.ptag.corner]:absolute [&_.ptag.corner]:top-0 [&_.ptag.corner]:right-0",
  "[&_.ptag.corner]:h-[32px] [&_.ptag.corner]:[padding:0_12px] [&_.ptag.corner]:text-[16px]",
  "[&_.ptag.corner.wi]:[box-shadow:none] [&_.face]:[display:inline-grid] [&_.face]:[place-items:center]",
  "[&_.face]:w-[40px] [&_.face]:h-[40px] [&_.face]:rounded-[50%] [&_.face]:overflow-hidden",
  "[&_.face]:[background:var(--map-1)] [&_.face]:flex-none [&_.face]:[box-shadow:0_0_0_2px_var(--surface)]",
  "[&_.face_img]:w-full [&_.face_img]:h-full [&_.face_img]:object-cover [&_.face_img]:[object-position:50%_20%]",
  "[&_.face.lg]:w-[56px] [&_.face.lg]:h-[56px] [&_.face_.ini]:[font:700_14px/1_var(--sans)]",
  "[&_.face_.ini]:text-(--text) [@media(max-width:760px)]:[&_.ptag.corner]:h-[28px]",
  "[@media(max-width:760px)]:[&_.ptag.corner]:[padding:0_8px] [@media(max-width:760px)]:[&_.ptag.corner]:text-[14px]",
  "[@media(max-width:760px)]:[&_.face.lg]:w-[48px] [@media(max-width:760px)]:[&_.face.lg]:h-[48px]",
  "[&_.ptag]:tracking-[.01em] [&_.ptag]:rounded-[12px] [&_.ptag.corner]:[border-radius:0_0_0_10px] [&_.face]:relative",
  "[&_.face_img]:absolute [&_.face_img]:[inset:0] [&_.won]:gap-[4px] [&_.won]:inline-flex [&_.won]:items-center",
  "[&_.won]:ml-[8px] [&_.won]:[padding:2px_8px] [&_.won]:[border:1.5px_solid_var(--text-muted)]",
  "[&_.won]:[border-radius:var(--r-pill)] [&_.won]:[font:700_14px/1.3_var(--sans)] [&_.won]:tracking-normal",
  "[&_.won]:text-(--text) [&_.won]:[background:transparent] [&_.won]:[vertical-align:middle]",
  "[&_.ptag]:[box-shadow:none] [&_.ptag]:[border:1px_solid_var(--chip-border)] [&_.ptag]:gap-[8px]",
  "[&_.ptag.wi]:[border:1px_solid_var(--chip-border)] [&_.ptag.wi]:tracking-[.01em] [&_.ptag.wi]:gap-[8px]",
  "[&_.ptag.wi]:[border-style:dashed] [&_.won]:[box-shadow:none]",
].join(" ");

const documentStyles = [
  "[@media(max-width:760px)]:[--hh:61px] [@media(max-width:760px)]:[--sec-gap:56px]",
  "[&:has(.jump.pjump)]:[scroll-padding-top:calc(var(--hh)_+_64px)] [@media(max-width:760px)]:[--gutter:16px]",
  "[@media(max-width:760px)]:[--page-top:24px]",
  "motion-safe:[&:has(#start-here)]:[scroll-behavior:smooth]",
].join(" ");

const fundingStyles = [
  "[&_.s-i]:[background:currentColor]",
  "[&_.s-c]:[background:repeating-linear-gradient(45deg,_currentColor_0_3px,_transparent_3px_7px)]",
  "[&_.s-s]:[background:radial-gradient(currentColor_1.6px,_transparent_2px)_0_0_/_6px_6px]",
  "[&_.s-o]:[background:linear-gradient(currentColor,_currentColor)_center_/_100%_2px_no-repeat]",
  "[&_.mx-individuals]:[background:var(--ramp-1)]! [&_.mx-committees]:[background:var(--ramp-2)]!",
  "[&_.mx-self]:[background:var(--ramp-3)]! [&_.mx-other]:[background:var(--ramp-4)]!",
].join(" ");

const formsStyles = [
  "[&_.hp]:absolute [&_.hp]:left-[-9999px] [&_.hp]:w-[1px] [&_.hp]:h-[1px] [&_.hp]:overflow-hidden [&_.finder]:grid",
  "[&_.finder]:gap-[16px] [&_.finder]:max-w-[520px] [&_.finder]:mt-[24px] [&_.finder]:[justify-items:start]",
  "[&_.finder_>_p]:m-0 [&_.finder_>_p]:text-(--text-muted) [&_.finder_label]:grid [&_.finder_label]:gap-[8px]",
  "[&_.finder_label]:w-full [&_.finder_label]:[font:600_16px/1.3_var(--sans)] [&_.finder_label]:text-(--text)",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:w-full",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:min-h-[48px]",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:[padding:10px_14px]",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:rounded-[12px]",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:[border:1px_solid_var(--border-strong)]",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:[background:var(--surface)]",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:text-(--text)",
  "[&_.finder_input:not([type='checkbox']):not([type='radio']):not(.sr-only)]:[font:400_18px/1.4_var(--sans)]",
  "[&_.finder_textarea]:w-full [&_.finder_textarea]:min-h-[140px] [&_.finder_textarea]:[padding:10px_14px]",
  "[&_.finder_textarea]:rounded-[12px] [&_.finder_textarea]:[border:1px_solid_var(--border-strong)]",
  "[&_.finder_textarea]:[background:var(--surface)] [&_.finder_textarea]:text-(--text)",
  "[&_.finder_textarea]:[font:400_18px/1.4_var(--sans)] [&_.finder_select]:w-full [&_.finder_select]:min-h-[48px]",
  "[&_.finder_select]:[padding:10px_14px] [&_.finder_select]:rounded-[12px]",
  "[&_.finder_select]:[border:1px_solid_var(--border-strong)] [&_.finder_select]:[background:var(--surface)]",
  "[&_.finder_select]:text-(--text) [&_.finder_select]:[font:400_18px/1.4_var(--sans)]",
  "[&_.finder_textarea]:[resize:vertical] [&_.finder_input:focus-visible]:[outline:0]",
  "[&_.finder_input:focus-visible]:[border-color:var(--focus,_#fff)]",
  "[&_.finder_input:focus-visible]:[box-shadow:var(--focus-ring,_0_0_0_3px_rgb(143_178_255_/_60%))]",
  "[&_.finder_textarea:focus-visible]:[outline:0] [&_.finder_textarea:focus-visible]:[border-color:var(--focus,_#fff)]",
  "[&_.finder_textarea:focus-visible]:[box-shadow:var(--focus-ring,_0_0_0_3px_rgb(143_178_255_/_60%))]",
  "[&_.finder_.ui-btn]:min-w-[200px] [&_.finder_[role='status']:empty]:hidden [&_.finder_.notice]:[padding:12px_16px]",
  "[&_.finder_.notice]:rounded-[12px] [&_.finder_.notice]:[background:var(--surface)] [&_.finder_.notice]:text-(--text)",
].join(" ");

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className={`${serif.variable} ${sans.variable} ${documentStyles}`}>
      <body className={[iconStyles, pageStyles, breadcrumbsStyles, peopleStyles, fundingStyles, formsStyles].join(" ")}>
        <ServiceWorker />
        <Suspense fallback={null}><GoatCounter /></Suspense>
        <a className="skip absolute left-[16px] top-[-60px] z-[100] [background:var(--navy)] text-(--on-navy) [padding:12px_16px] rounded-[12px] [&:focus]:top-[12px]" href="#main">Skip to content</a>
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
